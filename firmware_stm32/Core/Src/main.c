/* USER CODE BEGIN Header */
/**
  ******************************************************************************
  * @file           : main.c
  * @brief          : Main program body
  ******************************************************************************
  * @attention
  *
  * Copyright (c) 2026 STMicroelectronics.
  * All rights reserved.
  *
  * This software is licensed under terms that can be found in the LICENSE file
  * in the root directory of this software component.
  * If no LICENSE file comes with this software, it is provided AS-IS.
  *
  ******************************************************************************
  */
/* USER CODE END Header */
/* Includes ------------------------------------------------------------------*/
#include "main.h"
#include "adc.h"
#include "dma.h"
#include "i2c.h"
#include "rtc.h"
#include "usart.h"
#include "usb_device.h"
#include "gpio.h"

/* Private includes ----------------------------------------------------------*/
/* USER CODE BEGIN Includes */
#include "ec600n.h"
#include "irrigation_ctrl.h"
#include "aht30.h"
#include "console_cli.h"
#include "esp32_link.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>
/* USER CODE END Includes */

/* Private typedef -----------------------------------------------------------*/
/* USER CODE BEGIN PTD */

/* USER CODE END PTD */

/* Private define ------------------------------------------------------------*/
/* USER CODE BEGIN PD */
/* ========================================================================== */
/* DEFAULT BOOT MODE CONFIGURATION                                            */
/* -------------------------------------------------------------------------- */
/* Bạn có thể chọn chế độ mặc định khi vừa cấp nguồn:                        */
/* - SYS_MODE_DEBUG : Khởi động ở chế độ Test cảm biến (tắt 4G, in qua USB)   */
/* - SYS_MODE_NORMAL: Khởi động ở chế độ chạy thật 4G LTE + MQTT              */
/* -------------------------------------------------------------------------- */
/* LƯU Ý: Ở CẢ 2 CHẾ ĐỘ, BẠN CÓ THỂ GÕ LỆNH BẤT KỲ LÚC NÀO QUA CỔNG USB:    */
/*   - 'debug'  : Chuyển sang chế độ test cảm biến                            */
/*   - 'normal' : Chuyển sang chế độ chạy thật 4G MQTT                       */
/*   - 'dfu'    : Khởi động lại vào chế độ nạp firmware USB DFU Bootloader    */
/*   - 'status' : Xem trạng thái hiện tại của hệ thống và cảm biến           */
/*   - 'help'   : Xem danh sách lệnh                                          */
/* ========================================================================== */
#define DEFAULT_BOOT_MODE         SYS_MODE_NORMAL  /* Chế độ mặc định khi khởi động */

#define TELEMETRY_INTERVAL_MS     5000   /* 30 giây/lần gửi telemetry (có thể sửa thành 10000, 15000, 60000) */
#define MIN_TELEMETRY_INTERVAL_MS 1500    /* Cooldown to bundle rapid state changes into next packet */
#define MAX_PENDING_EVENTS        4
/* USER CODE END PD */

/* Private macro -------------------------------------------------------------*/
/* USER CODE BEGIN PM */

/* USER CODE END PM */

/* Private variables ---------------------------------------------------------*/

/* USER CODE BEGIN PV */
ec600n_device_t ec600n;
/* USER CODE END PV */

/* Private function prototypes -----------------------------------------------*/
void SystemClock_Config(void);
/* USER CODE BEGIN PFP */

/* USER CODE END PFP */

/* Private user code ---------------------------------------------------------*/
/* USER CODE BEGIN 0 */
typedef struct {
  char     json[256];
  uint16_t len;
} pending_event_t;

static pending_event_t s_event_queue[MAX_PENDING_EVENTS];
static uint8_t         s_event_q_head = 0;
static uint8_t         s_event_q_tail = 0;
static volatile bool   s_telemetry_requested = false;
static uint32_t        s_last_telemetry_sent_tick = 0;

static bool enqueue_event(const char *json, uint16_t len)
{
  uint8_t next = (s_event_q_head + 1) % MAX_PENDING_EVENTS;
  if (next == s_event_q_tail) {
    /* Queue full: drop oldest event to keep room for latest state */
    s_event_q_tail = (s_event_q_tail + 1) % MAX_PENDING_EVENTS;
  }
  if (len >= sizeof(s_event_queue[0].json)) {
    len = sizeof(s_event_queue[0].json) - 1;
  }
  memcpy(s_event_queue[s_event_q_head].json, json, len);
  s_event_queue[s_event_q_head].json[len] = '\0';
  s_event_queue[s_event_q_head].len = len;
  s_event_q_head = next;
  return true;
}

static bool dequeue_event(pending_event_t *out)
{
  if (s_event_q_head == s_event_q_tail) {
    return false;
  }
  *out = s_event_queue[s_event_q_tail];
  s_event_q_tail = (s_event_q_tail + 1) % MAX_PENDING_EVENTS;
  return true;
}

static float s_cached_temp = 29.4f;
static float s_cached_rh = 71.0f;

static void on_irrigation_event(const irrigation_event_info_t *ev)
{
  if (!ev || ev->type[0] == '\0') {
    return;
  }
  char event_buf[256];
  uint16_t ev_len = irrigation_build_event_json(event_buf, sizeof(event_buf), ev);
  if (ev_len > 0) {
    enqueue_event(event_buf, ev_len);
  }
  s_telemetry_requested = true;
}

/* Sort helper for 16-sample array (Insertion sort) */
static void sort_u16(uint16_t *arr, uint8_t n)
{
  for (uint8_t i = 1; i < n; i++) {
    uint16_t key = arr[i];
    int j = i - 1;
    while (j >= 0 && arr[j] > key) {
      arr[j + 1] = arr[j];
      j--;
    }
    arr[j + 1] = key;
  }
}

/* Helper to read analog moisture sensor from ADC1 with 16-sample trimmed average filter */
static uint16_t read_soil_moisture_filtered_raw(uint32_t channel)
{
  ADC_ChannelConfTypeDef sConfig = {0};
  sConfig.Channel = channel;
  sConfig.Rank = 1;
  sConfig.SamplingTime = ADC_SAMPLETIME_480CYCLES; /* 480 cycles for high-impedance capacitive sensor settling */
  HAL_ADC_ConfigChannel(&hadc1, &sConfig);

  /* Allow internal ADC MUX to settle and perform 2 dummy reads to flush Sample & Hold capacitor */
  for (volatile int d = 0; d < 400; d++);
  for (uint8_t dummy = 0; dummy < 2; dummy++) {
    HAL_ADC_Start(&hadc1);
    HAL_ADC_PollForConversion(&hadc1, 10);
    (void)HAL_ADC_GetValue(&hadc1);
    HAL_ADC_Stop(&hadc1);
  }

  #define ADC_SAMPLE_COUNT 16
  uint16_t samples[ADC_SAMPLE_COUNT];

  for (uint8_t i = 0; i < ADC_SAMPLE_COUNT; i++) {
    HAL_ADC_Start(&hadc1);
    HAL_ADC_PollForConversion(&hadc1, 10);
    samples[i] = (uint16_t)HAL_ADC_GetValue(&hadc1);
    HAL_ADC_Stop(&hadc1);
    for (volatile int d = 0; d < 200; d++);
  }

  /* Sort samples in ascending order */
  sort_u16(samples, ADC_SAMPLE_COUNT);

  /* Trim 2 lowest & 2 highest outliers, average middle 12 */
  uint32_t sum = 0;
  for (uint8_t i = 2; i < ADC_SAMPLE_COUNT - 2; i++) {
    sum += samples[i];
  }
  return (uint16_t)(sum / (ADC_SAMPLE_COUNT - 4));
}

static uint8_t get_active_relay_mask(void)
{
  irrigation_state_t st = {0};
  irrigation_get_state(&st);
  return (uint8_t)((st.pump   ? 0x01U : 0x00U) |
                   (st.valve1 ? 0x02U : 0x00U) |
                   (st.valve2 ? 0x04U : 0x00U) |
                   (st.valve3 ? 0x08U : 0x00U));
}

static uint32_t s_relay_change_tick = 0;

/* Helper to read all 4 soil sensors, compensate relay GND/Vref shift, and apply EMA low-pass filter */
static void read_all_soil_moisture_pct(float soil_pct[4])
{
  static float    s_ema_soil_pct[4]     = {-1.0f, -1.0f, -1.0f, -1.0f};
  static uint16_t s_baseline_raw[4]     = {0, 0, 0, 0};
  static int16_t  s_relay_adc_offset[4] = {0, 0, 0, 0};
  static uint8_t  s_prev_relay_mask     = 0xFFU;
  static bool     s_relay_offset_pending = false;
  static uint32_t s_last_adc_sample_tick = 0;

  uint32_t now = HAL_GetTick();
  uint8_t mask = get_active_relay_mask();

  if (s_prev_relay_mask == 0xFFU) {
    s_prev_relay_mask = mask;
  } else if (mask != s_prev_relay_mask) {
    s_prev_relay_mask = mask;
    s_relay_change_tick = now;
    if (mask == 0U) {
      /* All relays OFF: clear relay load offset and wait for rail recovery */
      for (uint8_t i = 0; i < 4; i++) {
        s_relay_adc_offset[i] = 0;
      }
      s_relay_offset_pending = false;
    } else {
      /* Relay(s) switched ON/changed: wait for coil & supply rail to settle, then tare offset */
      s_relay_offset_pending = true;
    }
  }

  /* Hold previous clean reading during 250ms relay switching settling window */
  if (s_ema_soil_pct[0] >= 0.0f) {
    if ((now - s_relay_change_tick) < 250U) {
      for (uint8_t i = 0; i < 4; i++) {
        soil_pct[i] = s_ema_soil_pct[i];
      }
      return;
    }
    if (!s_relay_offset_pending && (now - s_last_adc_sample_tick) < 250U) {
      for (uint8_t i = 0; i < 4; i++) {
        soil_pct[i] = s_ema_soil_pct[i];
      }
      return;
    }
  }

  s_last_adc_sample_tick = now;

  uint16_t raw[4];
  raw[0] = read_soil_moisture_filtered_raw(ADC_CHANNEL_0);
  raw[1] = read_soil_moisture_filtered_raw(ADC_CHANNEL_1);
  raw[2] = read_soil_moisture_filtered_raw(ADC_CHANNEL_2);
  raw[3] = read_soil_moisture_filtered_raw(ADC_CHANNEL_3);

  if (s_relay_offset_pending) {
    for (uint8_t i = 0; i < 4; i++) {
      if (s_baseline_raw[i] > 0U && raw[i] > s_baseline_raw[i]) {
        s_relay_adc_offset[i] = (int16_t)(raw[i] - s_baseline_raw[i]);
      } else {
        s_relay_adc_offset[i] = 0;
      }
    }
    s_relay_offset_pending = false;
  }

  for (uint8_t i = 0; i < 4; i++) {
    int32_t comp = (int32_t)raw[i] - (int32_t)s_relay_adc_offset[i];
    if (comp < 0) comp = 0;
    if (comp > 4095) comp = 4095;
    uint16_t raw_comp = (uint16_t)comp;

    s_baseline_raw[i] = raw_comp;
    float instant_pct = irrigation_calc_soil_pct(i, raw_comp);

    if (s_ema_soil_pct[i] < 0.0f) {
      s_ema_soil_pct[i] = instant_pct;
    } else {
      /* Exponential Moving Average: 30% new, 70% smoothed */
      s_ema_soil_pct[i] = (0.30f * instant_pct) + (0.70f * s_ema_soil_pct[i]);
    }
    soil_pct[i] = s_ema_soil_pct[i];
  }
}

/* Helper for debug mode: read both raw ADC and filtered % */
static void read_all_soil_sensors_debug(uint16_t raw_out[4], float pct_out[4])
{
  raw_out[0] = read_soil_moisture_filtered_raw(ADC_CHANNEL_0);
  raw_out[1] = read_soil_moisture_filtered_raw(ADC_CHANNEL_1);
  raw_out[2] = read_soil_moisture_filtered_raw(ADC_CHANNEL_2);
  raw_out[3] = read_soil_moisture_filtered_raw(ADC_CHANNEL_3);

  read_all_soil_moisture_pct(pct_out);
}

/* Send Telemetry packet matching README_FIRMWARE_MQTT.md Section 4 */
static bool send_telemetry_publish(void)
{
  if (!EC600N_IsMQTTConnected() || !EC600N_IsReady()) {
    return false; /* 4G LTE or MQTT not ready yet */
  }

  float soil_pct[4];
  read_all_soil_moisture_pct(soil_pct);

  /* Use cached temperature & humidity updated every 1s in main loop (avoids 80ms I2C delay during publish) */
  float temp_c = s_cached_temp;
  float rh_pct = s_cached_rh;
  int16_t rssi = EC600N_GetRssiDbm();

  char telemetry_buf[640];
  uint16_t len = irrigation_build_telemetry_json(telemetry_buf,
                                                sizeof(telemetry_buf),
                                                soil_pct,
                                                temp_c,
                                                rh_pct,
                                                rssi);
  if (len > 0) {
    ec600n_log("[APP] Telemetry -> '%s' (%u bytes):\r\n%s\r\n",
               EC600N_TOPIC_DATA, len, telemetry_buf);
    return EC600N_PublishEx(EC600N_TOPIC_DATA, (const uint8_t *)telemetry_buf, len, 1, 0);
  }
  return false;
}

/* Publish telemetry while preserving concurrent /command or /config requests and updating rate-limit ticks */
static bool dispatch_telemetry_publish(uint32_t *last_telemetry_tick,
                                       uint32_t *last_mqtt_pub_tick)
{
  bool had_req = s_telemetry_requested;
  s_telemetry_requested = false;
  bool ok = send_telemetry_publish();
  if (!ok && had_req) {
    s_telemetry_requested = true;
  }

  uint32_t pub_done = HAL_GetTick();
  *last_telemetry_tick = pub_done;
  s_last_telemetry_sent_tick = pub_done;
  *last_mqtt_pub_tick = (pub_done != 0U) ? pub_done : 1U;
  return ok;
}

/* Multi-Topic MQTT incoming message router (Non-blocking & Asynchronous) */
static void on_mqtt_message_received(const char *topic, const uint8_t *payload, uint16_t len)
{
  ec600n_log("[APP] MQTT Recv on topic '%s': %.*s\r\n", topic, len, payload);

  char json_buf[1024] = {0};
  if (len < sizeof(json_buf)) {
    memcpy(json_buf, payload, len);
    json_buf[len] = '\0';
  } else {
    return;
  }

  /* ROUTE 1: Topic /command (Downlink: Remote commands from Web HMI / Backend API) */
  /* Handles all action commands: start, stop, pump_on, pump_off, set_mode, estop, clear_fault, sync_rtc */
  if (strstr(topic, "/command") != NULL || strstr(topic, "command") != NULL) {
    irrigation_event_info_t ev;
    memset(&ev, 0, sizeof(ev));

    if (irrigation_handle_command(json_buf, &ev)) {
      /* If command triggered an event (e.g. sync_rtc, manual_start), enqueue for serialized publish */
      if (ev.type[0] != '\0') {
        on_irrigation_event(&ev);
      }

      /* Request immediate state telemetry update (handled asynchronously in main loop) */
      s_telemetry_requested = true;
    }
  }
  /* ROUTE 2: Topic /config (Downlink: Configuration object with retain=true) */
  else if (strstr(topic, "/config") != NULL || strstr(topic, "config") != NULL) {
    irrigation_handle_config(json_buf);
    s_telemetry_requested = true;
  }
}

static void on_sms_received(uint8_t index)
{
  ec600n_log("[APP] New SMS received at index %d\r\n", index);
  ec600n_sms_t sms;
  if (ec600n_sms_read(&g_ec600n_dev, index, &sms) == EC600N_OK) {
    ec600n_log("[APP] SMS content: %s\r\n", sms.text);
    /* Process REST/command payload from SMS text */
    irrigation_process_rest_payload(sms.text, NULL, 0);
    ec600n_sms_delete(&g_ec600n_dev, index);
  }
}

/**
 * @brief  Initializes the Quectel EC600N 4G LTE modem and subscriptions.
 */
void ec600n_system_init(void)
{
  /* 1. Khởi tạo modem và bộ thư viện MQTT trước */
  EC600N_Init();

  /* 2. Đăng ký các Callback SAU KHI INIT để không bị memset xóa mất */
  EC600N_SetMQTTRecvCallback(on_mqtt_message_received);
  ec600n_set_sms_recv_cb(&g_ec600n_dev, on_sms_received);

  /* 3. Đăng ký các topic cần Subscribe chuẩn theo backend: /command và /config */
  EC600N_Subscribe(EC600N_TOPIC_COMMAND, 1);
  EC600N_Subscribe(EC600N_TOPIC_CONFIG, 1);
}
void blink()
{
  HAL_GPIO_WritePin(LED_MCU_GPIO_Port,LED_MCU_Pin,GPIO_PIN_RESET);
  HAL_Delay(500);
  for (uint32_t i = 0; i < 75; i++)
  {
      esp32_link_process(HAL_GetTick());
      HAL_GPIO_TogglePin(LED_MCU_GPIO_Port, LED_MCU_Pin);
      HAL_Delay(200);
  }
  HAL_GPIO_WritePin(LED_MCU_GPIO_Port,LED_MCU_Pin,GPIO_PIN_SET);
}
/* USER CODE END 0 */

/**
  * @brief  The application entry point.
  * @retval int
  */
int main(void)
{

  /* USER CODE BEGIN 1 */
  /* Check if DFU Bootloader was requested via CLI command */
  RCC->APB1ENR |= RCC_APB1ENR_PWREN;
  PWR->CR |= PWR_CR_DBP;
  if (RTC->BKP0R == DFU_BOOT_MAGIC_WORD || DFU_RAM_FLAG == DFU_BOOT_MAGIC_WORD) {
    RTC->BKP0R = 0;
    DFU_RAM_FLAG = 0;
    PWR->CR &= ~PWR_CR_DBP;

    /* Remap System Memory (0x1FFF0000) to 0x00000000 */
    RCC->APB2ENR |= RCC_APB2ENR_SYSCFGEN;
    SYSCFG->MEMRMP = 0x01;

    /* Jump to ST System Memory Bootloader (USB DFU) */
    uint32_t boot_addr = 0x1FFF0000;
    __set_MSP(*(volatile uint32_t *)boot_addr);
    void (*SysMemBootJump)(void) = (void (*)(void)) (*(volatile uint32_t *)(boot_addr + 4));
    SysMemBootJump();
    while (1);
  }
  /* USER CODE END 1 */

  /* MCU Configuration--------------------------------------------------------*/

  /* Reset of all peripherals, Initializes the Flash interface and the Systick. */
  HAL_Init();

  /* USER CODE BEGIN Init */

  /* USER CODE END Init */

  /* Configure the system clock */
  SystemClock_Config();

  /* USER CODE BEGIN SysInit */

  /* USER CODE END SysInit */

  /* Initialize all configured peripherals */
  MX_GPIO_Init();
  MX_DMA_Init();
  MX_ADC1_Init();
  MX_I2C1_Init();
  MX_USB_DEVICE_Init();
  MX_USART1_UART_Init();
  MX_RTC_Init();
  /* USER CODE BEGIN 2 */

  /* Initialize ESP32 <-> STM32 heartbeat right away (runs during 15s boot blink) */
  esp32_link_init();

  /* Initialize AHT30 Temperature & Humidity sensor on I2C1 (PB6=SCL, PB7=SDA) */
  bool aht30_detected = aht30_init(&hi2c1);

  blink();

  /* Initialize Irrigation Actuators & Safety Interlocks */
  irrigation_init();
  irrigation_set_event_callback(on_irrigation_event);
  {
    float init_soil[4];
    read_all_soil_moisture_pct(init_soil);
  }

  /* Initialize Console CLI with default boot mode */
  console_cli_init(DEFAULT_BOOT_MODE);

  /* Initialize AHT30 already ran; keep EC600N logic below */

  ec600n_log("\r\n====================================================================\r\n");
  ec600n_log("   STM32F401 + EC600N 4G LTE IoT SMART IRRIGATION SYSTEM          \r\n");
  ec600n_log("--------------------------------------------------------------------\r\n");
  ec600n_log(" * Initial Mode : %s\r\n", console_get_mode_name(g_current_mode));
  ec600n_log(" * AHT30 Sensor : %s\r\n", aht30_detected ? "DETECTED & READY" : "NOT DETECTED");
  ec600n_log(" * USB CLI Active: Type 'help' for command list                     \r\n");
  ec600n_log("   - 'debug'    : Switch to Sensor Debug Test mode (pause 4G)       \r\n");
  ec600n_log("   - 'normal'   : Switch to Normal Production mode (4G LTE MQTT)    \r\n");
  ec600n_log("   - 'dfu'      : Reboot into STM32 USB DFU Bootloader for flashing \r\n");
  ec600n_log("   - 'status'   : View detailed system & sensor status              \r\n");
  ec600n_log("====================================================================\r\n\r\n");

  static bool s_ec600n_initialized = false;
  if (g_current_mode == SYS_MODE_NORMAL) {
    ec600n_system_init();
    s_ec600n_initialized = true;
  }
  /* USER CODE END 2 */

  /* Infinite loop */
  /* USER CODE BEGIN WHILE */
  uint32_t last_heartbeat = 0;
  uint32_t last_sensor_log_tick = 0;
  uint32_t last_telemetry_tick = 0;
  uint32_t last_physics_tick = HAL_GetTick();
  bool     initial_telemetry_sent = false;

  while (1)
  {
    /* 1. Process USB CLI input commands (works in BOTH modes!) */
    console_cli_process();

    uint32_t now = HAL_GetTick();

    /* 1b. Service ESP32 heartbeat ping, PA5 decoder & watchdog (works in BOTH modes!) */
    esp32_link_process(now);

    /* 2. Execute active mode logic */
    if (g_current_mode == SYS_MODE_DEBUG)
    {
      /* ------------------------------------------------------------------ */
      /* SENSOR DEBUG TEST MODE                                             */
      /* ------------------------------------------------------------------ */
      if (now - last_sensor_log_tick >= 200) {
        last_sensor_log_tick = now;

        /* 1. Read 4 capacitive soil moisture sensors (Raw ADC + Filtered %) */
        uint16_t raw_soil[4] = {0};
        float    pct_soil[4] = {0.0f};
        read_all_soil_sensors_debug(raw_soil, pct_soil);

        /* 2. Read AHT30 temperature, humidity, and calculate VPD */
        float temp_c = 0.0f;
        float rh_pct = 0.0f;
        bool aht_read_ok = aht30_read(&hi2c1, &temp_c, &rh_pct);
        float vpd_kpa = aht_read_ok ? irrigation_calc_vpd(temp_c, rh_pct) : 0.0f;

        /* 3. Output formatted data via USB CDC */
        ec600n_log("[SOIL SENSORS] CH0(PA0): %4u (%5.1f%%) | CH1(PA1): %4u (%5.1f%%) | CH2(PA2): %4u (%5.1f%%) | CH3(PA3): %4u (%5.1f%%)\r\n",
                   raw_soil[0], pct_soil[0],
                   raw_soil[1], pct_soil[1],
                   raw_soil[2], pct_soil[2],
                   raw_soil[3], pct_soil[3]);

        if (aht_read_ok) {
          ec600n_log("[AHT30 I2C1  ] Temp: %5.1f *C | RH: %5.1f %% | VPD: %5.2f kPa | Status: OK\r\n",
                     temp_c, rh_pct, vpd_kpa);
        } else {
          ec600n_log("[AHT30 I2C1  ] Status: DISCONNECTED or I2C READ TIMEOUT\r\n");
        }

        char rtc_now_str[40];
        rtc_get_iso_str(rtc_now_str, sizeof(rtc_now_str));
        ec600n_log("[RTC CLOCK   ] Time: %s | Epoch: %lu | Synced: %s\r\n",
                   rtc_now_str, (unsigned long)rtc_get_epoch(),
                   rtc_is_synced() ? "YES (Cloud Synced)" : "NO (Default/Running)");
        ec600n_log("--------------------------------------------------------------------------------\r\n");

        HAL_GPIO_TogglePin(LED_MCU_GPIO_Port, LED_MCU_Pin);
      }
    }
    else
    {
      /* ------------------------------------------------------------------ */
      /* NORMAL / PRODUCTION MODE (EC600N 4G LTE + MQTT)                    */
      /* ------------------------------------------------------------------ */
      HAL_GPIO_WritePin(LED_MCU_GPIO_Port, LED_MCU_Pin, GPIO_PIN_RESET);
      if (esp32_link_consume_ec600n_reset()) {
        s_ec600n_initialized = false;
        initial_telemetry_sent = false;
      }
      if (!s_ec600n_initialized) {
        ec600n_log("[APP] Initializing EC600N 4G LTE Modem...\r\n");
        ec600n_system_init();
        s_ec600n_initialized = true;
      }

      /* Service EC600N state machine, DMA reception, and URC dispatcher */
      EC600N_Process();

      /* Periodically update cached temperature & humidity from AHT30 every 1s (skip during relay transient) */
      static uint32_t s_last_aht30_read = 0;
      if ((now - s_last_aht30_read >= 1000) && (now - s_relay_change_tick >= 250)) {
        s_last_aht30_read = now;
        float t, h;
        if (aht30_read(&hi2c1, &t, &h)) {
          s_cached_temp = t;
          s_cached_rh = h;
        }
      }

      /* Step physics (flow integration and auto mode evaluation) */
      uint32_t delta_physics = now - last_physics_tick;
      if (delta_physics >= 100) { /* Update physics every 100ms */
        last_physics_tick = now;
        float current_soil_pct[4];
        read_all_soil_moisture_pct(current_soil_pct);
        irrigation_step_physics(delta_physics, current_soil_pct, s_cached_temp, s_cached_rh);
      }

      static uint32_t s_last_mqtt_pub_tick = 0;

      /* Outbound MQTT serialized publisher (only when modem is READY and CONNECTED) */
      if (EC600N_IsMQTTConnected() && EC600N_IsReady()) {
        static uint32_t s_last_network_sync_tick = 0;

        /* Tự động đồng bộ giờ RTC từ mạng 4G/NTP khi vừa kết nối hoặc định kỳ mỗi 1 giờ để chống trôi thạch anh */
        if (s_last_network_sync_tick == 0 || (now - s_last_network_sync_tick >= 3600000)) {
          s_last_network_sync_tick = now;
          ec600n_time_t nitz_time;
          if (ec600n_get_time(&g_ec600n_dev, &nitz_time) == EC600N_OK && nitz_time.year >= 2024) {
            irrigation_sync_time_from_ec600n(&nitz_time);
          }
        }

        if (!initial_telemetry_sent) {
          if (s_last_mqtt_pub_tick == 0 || (now - s_last_mqtt_pub_tick >= MIN_TELEMETRY_INTERVAL_MS)) {
            ec600n_log("[APP] MQTT Connected! Sending initial telemetry...\r\n");
            if (dispatch_telemetry_publish(&last_telemetry_tick, &s_last_mqtt_pub_tick)) {
              initial_telemetry_sent = true;
            }
          }
        } else if (now - s_last_mqtt_pub_tick >= 150) {
          /* Priority 1: Dispatch any pending command/actuator events (spaced by >=150ms) */
          pending_event_t ev;
          if (dequeue_event(&ev)) {
            ec600n_log("[APP] Dispatching Event -> '%s': %s\r\n", EC600N_TOPIC_EVENTS, ev.json);
            EC600N_PublishEx(EC600N_TOPIC_EVENTS, (const uint8_t *)ev.json, ev.len, 1, 0);
            s_last_mqtt_pub_tick = HAL_GetTick();
          }
          /* Priority 2: State-change telemetry requested by downlink command (rate-limited) */
          else if (s_telemetry_requested && (now - s_last_telemetry_sent_tick >= MIN_TELEMETRY_INTERVAL_MS)) {
            ec600n_log("[APP] Dispatching State Change Telemetry...\r\n");
            dispatch_telemetry_publish(&last_telemetry_tick, &s_last_mqtt_pub_tick);
          }
          /* Priority 3: Periodic sensor telemetry */
          else if (now - last_telemetry_tick >= TELEMETRY_INTERVAL_MS) {
            dispatch_telemetry_publish(&last_telemetry_tick, &s_last_mqtt_pub_tick);
          }
        }
      } else {
        initial_telemetry_sent = false;
        s_last_mqtt_pub_tick = 0;
      }

      /* Heartbeat LED blink every 1 second */
      if (now - last_heartbeat >= 1000) {
        last_heartbeat = now;
        HAL_GPIO_TogglePin(LED_MCU_GPIO_Port, LED_MCU_Pin);
      }
    }
    /* USER CODE END WHILE */

    /* USER CODE BEGIN 3 */
  }
  /* USER CODE END 3 */
}

/**
  * @brief System Clock Configuration
  * @retval None
  */
void SystemClock_Config(void)
{
  RCC_OscInitTypeDef RCC_OscInitStruct = {0};
  RCC_ClkInitTypeDef RCC_ClkInitStruct = {0};

  /** Configure the main internal regulator output voltage
  */
  __HAL_RCC_PWR_CLK_ENABLE();
  __HAL_PWR_VOLTAGESCALING_CONFIG(PWR_REGULATOR_VOLTAGE_SCALE2);

  /** Initializes the RCC Oscillators according to the specified parameters
  * in the RCC_OscInitTypeDef structure.
  */
  RCC_OscInitStruct.OscillatorType = RCC_OSCILLATORTYPE_HSE|RCC_OSCILLATORTYPE_LSE;
  RCC_OscInitStruct.HSEState = RCC_HSE_ON;
  RCC_OscInitStruct.LSEState = RCC_LSE_ON;
  RCC_OscInitStruct.PLL.PLLState = RCC_PLL_ON;
  RCC_OscInitStruct.PLL.PLLSource = RCC_PLLSOURCE_HSE;
  RCC_OscInitStruct.PLL.PLLM = 15;
  RCC_OscInitStruct.PLL.PLLN = 144;
  RCC_OscInitStruct.PLL.PLLP = RCC_PLLP_DIV4;
  RCC_OscInitStruct.PLL.PLLQ = 5;
  if (HAL_RCC_OscConfig(&RCC_OscInitStruct) != HAL_OK)
  {
    Error_Handler();
  }

  /** Initializes the CPU, AHB and APB buses clocks
  */
  RCC_ClkInitStruct.ClockType = RCC_CLOCKTYPE_HCLK|RCC_CLOCKTYPE_SYSCLK
                              |RCC_CLOCKTYPE_PCLK1|RCC_CLOCKTYPE_PCLK2;
  RCC_ClkInitStruct.SYSCLKSource = RCC_SYSCLKSOURCE_PLLCLK;
  RCC_ClkInitStruct.AHBCLKDivider = RCC_SYSCLK_DIV1;
  RCC_ClkInitStruct.APB1CLKDivider = RCC_HCLK_DIV2;
  RCC_ClkInitStruct.APB2CLKDivider = RCC_HCLK_DIV1;

  if (HAL_RCC_ClockConfig(&RCC_ClkInitStruct, FLASH_LATENCY_1) != HAL_OK)
  {
    Error_Handler();
  }
}

/* USER CODE BEGIN 4 */

/* USER CODE END 4 */

/**
  * @brief  This function is executed in case of error occurrence.
  * @retval None
  */
void Error_Handler(void)
{
  /* USER CODE BEGIN Error_Handler_Debug */
  /* User can add his own implementation to report the HAL error return state */
  __disable_irq();
  while (1)
  {
  }
  /* USER CODE END Error_Handler_Debug */
}
#ifdef USE_FULL_ASSERT
/**
  * @brief  Reports the name of the source file and the source line number
  *         where the assert_param error has occurred.
  * @param  file: pointer to the source file name
  * @param  line: assert_param error line source number
  * @retval None
  */
void assert_failed(uint8_t *file, uint32_t line)
{
  /* USER CODE BEGIN 6 */
  /* User can add his own implementation to report the file name and line number,
     ex: printf("Wrong parameters value: file %s on line %d\r\n", file, line) */
  /* USER CODE END 6 */
}
#endif /* USE_FULL_ASSERT */
