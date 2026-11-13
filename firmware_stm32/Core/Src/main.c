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
#define DEVICE_ID                 "node_01"
#define MQTT_TOPIC_CONTROL        "irrigation/" DEVICE_ID "/control"   /* 1. Downlink: Control 4 relays */
#define MQTT_TOPIC_ACTION_ACK     "irrigation/" DEVICE_ID "/ack"       /* 2. Uplink: Action confirmation to backend */
#define MQTT_TOPIC_SENSOR_SYNC    "irrigation/" DEVICE_ID "/sensors"   /* 3. Uplink: Real-time sensor sync for WebSocket */
#define MQTT_TOPIC_SYNC_REQ       "irrigation/" DEVICE_ID "/sync_req"  /* Optional Downlink: Force sensor sync */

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

/* Sync sensor data & actuator state for WebSocket broadcasting */
static void send_sensor_telemetry_sync(void)
{
  if (!EC600N_IsMQTTConnected()) {
    return; /* 4G / MQTT not connected */
  }

  uint16_t raw1 = read_soil_moisture_raw(ADC_CHANNEL_0);
  uint16_t raw2 = read_soil_moisture_raw(ADC_CHANNEL_1);
  uint16_t raw3 = read_soil_moisture_raw(ADC_CHANNEL_2);
  uint16_t raw4 = read_soil_moisture_raw(ADC_CHANNEL_3);

  irrigation_state_t st;
  irrigation_get_state(&st);

  char payload[256];
  snprintf(payload, sizeof(payload),
           "{\"device_id\":\"%s\",\"sensors\":[%u,%u,%u,%u],\"pump\":%d,\"valve1\":%d,\"valve2\":%d,\"valve3\":%d,\"rssi_dbm\":%d}",
           DEVICE_ID, raw1, raw2, raw3, raw4,
           st.pump ? 1 : 0, st.valve1 ? 1 : 0, st.valve2 ? 1 : 0, st.valve3 ? 1 : 0,
           EC600N_GetRssiDbm());

  ec600n_log("[APP] Syncing sensor data to '%s': %s\r\n", MQTT_TOPIC_SENSOR_SYNC, payload);
  EC600N_Publish(MQTT_TOPIC_SENSOR_SYNC, (const uint8_t *)payload, (uint16_t)strlen(payload));
}

/* Multi-Topic MQTT incoming message router */
static void on_mqtt_message_received(const char *topic, const uint8_t *payload, uint16_t len)
{
  ec600n_log("[APP] MQTT Recv on topic '%s': %.*s\r\n", topic, len, payload);

  char json_buf[160] = {0};
  if (len < sizeof(json_buf)) {
    memcpy(json_buf, payload, len);
    json_buf[len] = '\0';
  } else {
    return;
  }

  /* TOPIC 1: Control 4 Relays (Motor Water Pump PB4 + Solenoid Valves PB5, PB8, PB9) */
  if (strcmp(topic, MQTT_TOPIC_CONTROL) == 0 || strstr(topic, "control") != NULL) {
    char action_ack[160] = {0};
    /* Process payload through Safety Interlock */
    irrigation_process_rest_payload(json_buf, action_ack, sizeof(action_ack));

    /* TOPIC 2: Immediately send back the action confirmation to the backend */
    EC600N_Publish(MQTT_TOPIC_ACTION_ACK, (const uint8_t *)action_ack, (uint16_t)strlen(action_ack));
    ec600n_log("[APP] Action result sent back to '%s': %s\r\n", MQTT_TOPIC_ACTION_ACK, action_ack);
  }
  /* TOPIC 3: On-demand request to sync sensor data */
  else if (strcmp(topic, MQTT_TOPIC_SYNC_REQ) == 0 || strstr(topic, "sync") != NULL) {
    send_sensor_telemetry_sync();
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
  /* 1. Register callbacks */
  EC600N_SetMQTTRecvCallback(on_mqtt_message_received);
  ec600n_set_sms_recv_cb(&g_ec600n_dev, on_sms_received);

  /* 2. Register multi-topics to subscribe */
  EC600N_Subscribe(MQTT_TOPIC_CONTROL, 1);
  EC600N_Subscribe(MQTT_TOPIC_SYNC_REQ, 1);

  /* 3. Start state machine initialization */
  EC600N_Init();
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
  MX_USART1_UART_Init();
  /* USER CODE BEGIN 2 */
  HAL_Delay(5000);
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
  uint32_t last_sensor_sync = 0;
  uint32_t last_rest_poll = 0;
  while (1)
  {
    /* Service EC600N state machine, DMA reception, and URC dispatcher */
    EC600N_Process();

    /* Heartbeat LED blink every 1 second */
    if (HAL_GetTick() - last_heartbeat >= 1000) {
      last_heartbeat = HAL_GetTick();
      HAL_GPIO_TogglePin(LED_MCU_GPIO_Port, LED_MCU_Pin);
    }

    /* Periodic sensor telemetry sync for WebSocket server (every 10s) */
    if (HAL_GetTick() - last_sensor_sync >= 10000) {
      last_sensor_sync = HAL_GetTick();
      if (EC600N_IsMQTTConnected()) {
        send_sensor_telemetry_sync();
      }
    }

    /* Optional: Periodic REST API poll from backend every 30 seconds */
    if (HAL_GetTick() - last_rest_poll >= 30000) {
      last_rest_poll = HAL_GetTick();
      if (EC600N_GetIP()[0] != '\0') {
        /* Example: Poll custom backend REST endpoint */
        /* irrigation_poll_backend_api(&g_ec600n_dev, "http://api.yourdomain.com/irrigation/control", NULL, 0); */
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
