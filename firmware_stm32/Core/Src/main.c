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
#include "usart.h"
#include "usb_device.h"
#include "gpio.h"

/* Private includes ----------------------------------------------------------*/
/* USER CODE BEGIN Includes */
#include "ec600n.h"
#include "irrigation_ctrl.h"
#include <stdio.h>
/* USER CODE END Includes */

/* Private typedef -----------------------------------------------------------*/
/* USER CODE BEGIN PTD */

/* USER CODE END PTD */

/* Private define ------------------------------------------------------------*/
/* USER CODE BEGIN PD */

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
#define TELEMETRY_INTERVAL_MS     10000   /* 10 seconds interval as requested */

/* Helper to read analog moisture sensor from ADC1 */
static uint16_t read_soil_moisture_raw(uint32_t channel)
{
  ADC_ChannelConfTypeDef sConfig = {0};
  sConfig.Channel = channel;
  sConfig.Rank = 1;
  sConfig.SamplingTime = ADC_SAMPLETIME_28CYCLES;
  HAL_ADC_ConfigChannel(&hadc1, &sConfig);
  HAL_ADC_Start(&hadc1);
  HAL_ADC_PollForConversion(&hadc1, 10);
  uint16_t val = (uint16_t)HAL_ADC_GetValue(&hadc1);
  HAL_ADC_Stop(&hadc1);
  return val;
}

/* Helper to read all 4 soil sensors and calculate calibrated percentages */
static void read_all_soil_moisture_pct(float soil_pct[4])
{
  uint16_t raw0 = read_soil_moisture_raw(ADC_CHANNEL_0); /* PA0: B-1 */
  uint16_t raw1 = read_soil_moisture_raw(ADC_CHANNEL_1); /* PA1: B-3 */
  uint16_t raw2 = read_soil_moisture_raw(ADC_CHANNEL_2); /* PA2: C-1 */
  uint16_t raw3 = read_soil_moisture_raw(ADC_CHANNEL_3); /* PA3: C-3 */

  soil_pct[0] = irrigation_calc_soil_pct(0, raw0);
  soil_pct[1] = irrigation_calc_soil_pct(1, raw1);
  soil_pct[2] = irrigation_calc_soil_pct(2, raw2);
  soil_pct[3] = irrigation_calc_soil_pct(3, raw3);
}

/* Send Telemetry packet matching README_FIRMWARE_MQTT.md Section 4 */
static void send_telemetry_publish(void)
{
  if (!EC600N_IsMQTTConnected()) {
    return; /* 4G LTE or MQTT not ready yet */
  }

  float soil_pct[4];
  read_all_soil_moisture_pct(soil_pct);

  /* Default environmental readings (from SHT31 or ambient baseline) */
  float temp_c = 29.4f;
  float rh_pct = 71.0f;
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
    EC600N_PublishEx(EC600N_TOPIC_DATA, (const uint8_t *)telemetry_buf, len, 1, 0);
  }
}

/* Multi-Topic MQTT incoming message router */
static void on_mqtt_message_received(const char *topic, const uint8_t *payload, uint16_t len)
{
  ec600n_log("[APP] MQTT Recv on topic '%s': %.*s\r\n", topic, len, payload);

  char json_buf[512] = {0};
  if (len < sizeof(json_buf)) {
    memcpy(json_buf, payload, len);
    json_buf[len] = '\0';
  } else {
    return;
  }

  /* ROUTE 1: Topic /command (Downlink: Remote commands from Web HMI / Backend) */
  if (strstr(topic, "/command") != NULL || strstr(topic, "command") != NULL) {
    irrigation_event_info_t ev;
    memset(&ev, 0, sizeof(ev));

    if (irrigation_handle_command(json_buf, &ev)) {
      /* If command triggered an event, publish to /events */
      if (ev.type[0] != '\0') {
        char event_buf[256];
        uint16_t ev_len = irrigation_build_event_json(event_buf, sizeof(event_buf), &ev);
        if (ev_len > 0) {
          ec600n_log("[APP] Event -> '%s': %s\r\n", EC600N_TOPIC_EVENTS, event_buf);
          EC600N_PublishEx(EC600N_TOPIC_EVENTS, (const uint8_t *)event_buf, ev_len, 1, 0);
        }
      }

      /* CRITICAL: Immediately send back updated telemetry so Web HMI reflects state in real time! */
      send_telemetry_publish();
    }
  }
  /* ROUTE 2: Topic /config (Downlink: Configuration object with retain=true) */
  else if (strstr(topic, "/config") != NULL || strstr(topic, "config") != NULL) {
    irrigation_handle_config(json_buf);
    /* Reflect updated settings in next telemetry */
    send_telemetry_publish();
  }
  /* ROUTE 3: Optional On-demand telemetry sync request */
  else if (strstr(topic, "sync") != NULL) {
    send_telemetry_publish();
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

  /* 3. Đăng ký các topic cần Subscribe */
  EC600N_Subscribe(EC600N_TOPIC_COMMAND, 1);
  EC600N_Subscribe(EC600N_TOPIC_CONFIG, 1);
}
void blink()
{
  HAL_GPIO_WritePin(LED_MCU_GPIO_Port, LED_MCU_Pin, GPIO_PIN_RESET);HAL_Delay(50);
  HAL_GPIO_WritePin(LED_MCU_GPIO_Port, LED_MCU_Pin, GPIO_PIN_SET);HAL_Delay(50);
  HAL_GPIO_WritePin(LED_MCU_GPIO_Port, LED_MCU_Pin, GPIO_PIN_RESET);HAL_Delay(50);
  HAL_GPIO_WritePin(LED_MCU_GPIO_Port, LED_MCU_Pin, GPIO_PIN_SET);HAL_Delay(50);
  HAL_GPIO_WritePin(LED_MCU_GPIO_Port, LED_MCU_Pin, GPIO_PIN_RESET);HAL_Delay(50);
  HAL_GPIO_WritePin(LED_MCU_GPIO_Port, LED_MCU_Pin, GPIO_PIN_SET);HAL_Delay(50);
  HAL_GPIO_WritePin(LED_MCU_GPIO_Port, LED_MCU_Pin, GPIO_PIN_RESET);HAL_Delay(50);
  HAL_GPIO_WritePin(LED_MCU_GPIO_Port, LED_MCU_Pin, GPIO_PIN_SET);HAL_Delay(50);
  HAL_GPIO_WritePin(LED_MCU_GPIO_Port, LED_MCU_Pin, GPIO_PIN_RESET);HAL_Delay(50);
  HAL_GPIO_WritePin(LED_MCU_GPIO_Port, LED_MCU_Pin, GPIO_PIN_SET);HAL_Delay(50);
  HAL_GPIO_WritePin(LED_MCU_GPIO_Port, LED_MCU_Pin, GPIO_PIN_RESET);HAL_Delay(50);
  HAL_GPIO_WritePin(LED_MCU_GPIO_Port, LED_MCU_Pin, GPIO_PIN_SET);HAL_Delay(50);
}
/* USER CODE END 0 */

/**
  * @brief  The application entry point.
  * @retval int
  */
int main(void)
{

  /* USER CODE BEGIN 1 */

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
  MX_I2C2_Init();
  MX_I2C3_Init();
  MX_USB_DEVICE_Init();

  HAL_Delay(5000);
  blink();

  MX_USART1_UART_Init();
  /* USER CODE BEGIN 2 */
  HAL_Delay(5000);
  blink();
  ec600n_log("\r\n==============================================\r\n");
  ec600n_log("   STM32F401 + Quectel EC600N 4G LTE System    \r\n");
  ec600n_log("==============================================\r\n");

  /* 0. Initialize Irrigation Actuators: Motor Pump (PB4) and Valves (PB5, PB8, PB9) */
  irrigation_init();

  /* Demonstrate Safety Interlock Rule via REST payload simulation */
  char test_resp[128];
  ec600n_log("[APP] Testing Safety Interlock...\r\n");
  /* Attempting to turn on pump with NO valves open -> DENIED by Safety Interlock */
  irrigation_process_rest_payload("{\"pump\":1,\"valve1\":0,\"valve2\":0,\"valve3\":0}", test_resp, sizeof(test_resp));
  ec600n_log("[APP] Interlock Test 1 (0 valves open): %s\r\n", test_resp);

  /* Turning on Valve 1 + Pump -> ALLOWED */
  irrigation_process_rest_payload("{\"pump\":1,\"valve1\":1,\"valve2\":0,\"valve3\":0}", test_resp, sizeof(test_resp));
  ec600n_log("[APP] Interlock Test 2 (1 valve open): %s\r\n", test_resp);

  /* Return to safe idle state (all off) */
  irrigation_emergency_stop();

  /* 1. Initialize EC600N 4G LTE Modem, Data & Cloud Services */
  ec600n_system_init();
  /* USER CODE END 2 */

  /* Infinite loop */
  /* USER CODE BEGIN WHILE */
  uint32_t last_heartbeat = 0;
  uint32_t last_telemetry_tick = 0;
  uint32_t last_physics_tick = HAL_GetTick();
  bool     initial_telemetry_sent = false;

  while (1)
  {
    /* Service EC600N state machine, DMA reception, and URC dispatcher */
    EC600N_Process();

    /* Step physics (flow integration and auto mode evaluation) */
    uint32_t now = HAL_GetTick();
    uint32_t delta_physics = now - last_physics_tick;
    if (delta_physics >= 100) { /* Update physics every 100ms */
      last_physics_tick = now;
      float current_soil_pct[4];
      read_all_soil_moisture_pct(current_soil_pct);
      irrigation_step_physics(delta_physics, current_soil_pct);
    }

    /* Send initial telemetry as soon as MQTT connection is READY */
    if (EC600N_IsMQTTConnected()) {
      if (!initial_telemetry_sent) {
        initial_telemetry_sent = true;
        last_telemetry_tick = now;
        ec600n_log("[APP] MQTT Connected! Sending initial telemetry...\r\n");
        send_telemetry_publish();
      }
    } else {
      initial_telemetry_sent = false;
    }

    /* Heartbeat LED blink every 1 second */
    if (now - last_heartbeat >= 1000) {
      last_heartbeat = now;
      HAL_GPIO_TogglePin(LED_MCU_GPIO_Port, LED_MCU_Pin);
    }

    /* Periodic sensor telemetry publish to iot/devices/{device_id}/data */
    if (now - last_telemetry_tick >= TELEMETRY_INTERVAL_MS) {
      last_telemetry_tick = now;
      if (EC600N_IsMQTTConnected()) {
        send_telemetry_publish();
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
  RCC_OscInitStruct.OscillatorType = RCC_OSCILLATORTYPE_HSE;
  RCC_OscInitStruct.HSEState = RCC_HSE_ON;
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
