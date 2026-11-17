#include "esp32_link.h"
#include "main.h"
#include "ec600n.h"

#if EC600N_RESET_ACTIVE_LOW
#define EC600N_IDLE_STATE   GPIO_PIN_SET
#define EC600N_ACTIVE_STATE GPIO_PIN_RESET
#else
#define EC600N_IDLE_STATE   GPIO_PIN_RESET
#define EC600N_ACTIVE_STATE GPIO_PIN_SET
#endif

static volatile uint32_t s_last_cmd_ms = 0;
static volatile bool     s_ec600n_cmd_pending = false;

static bool     s_last_alert_pin = false;
static bool     s_esp32_reset_active = false;
static uint32_t s_esp32_reset_until_ms = 0;

static bool     s_ec600n_reset_active = false;
static uint32_t s_ec600n_reset_until_ms = 0;
static uint32_t s_ec600n_reset_count = 0;
static bool     s_ec600n_reinit_pending = false;

void esp32_link_init(void)
{
  HAL_GPIO_WritePin(PING_ESP32_GPIO_Port, PING_ESP32_Pin, GPIO_PIN_RESET);
  HAL_GPIO_WritePin(ESP32_RESET_GPIO_Port, ESP32_RESET_Pin, GPIO_PIN_SET);
  HAL_GPIO_WritePin(EC600N_RESET_GPIO_Port, EC600N_RESET_Pin, EC600N_IDLE_STATE);

  /* PA5 (ESP32_STATUS): rising-edge EXTI with pull-down to catch ESP32 HIGH pulse
   * even while blocking AT/I2C calls run in the main loop. */
  GPIO_InitTypeDef GPIO_InitStruct = {0};
  GPIO_InitStruct.Pin  = ESP32_STATUS_Pin;
  GPIO_InitStruct.Mode = GPIO_MODE_IT_RISING;
  GPIO_InitStruct.Pull = GPIO_PULLDOWN;
  HAL_GPIO_Init(ESP32_STATUS_GPIO_Port, &GPIO_InitStruct);

  HAL_NVIC_SetPriority(EXTI9_5_IRQn, 5, 0);
  HAL_NVIC_EnableIRQ(EXTI9_5_IRQn);

  s_last_cmd_ms = HAL_GetTick();
  s_ec600n_cmd_pending = false;
  s_last_alert_pin = false;
}

void esp32_link_trigger_esp32_reset(void)
{
  if (s_esp32_reset_active) {
    return;
  }
  HAL_GPIO_WritePin(ESP32_RESET_GPIO_Port, ESP32_RESET_Pin, GPIO_PIN_RESET);
  s_esp32_reset_active = true;
  s_esp32_reset_until_ms = HAL_GetTick() + ESP32_RESET_PULSE_MS;
}

void esp32_link_trigger_ec600n_reset(void)
{
  if (s_ec600n_reset_active) {
    return;
  }
  EC600N_ClearResetAlert();
  HAL_GPIO_WritePin(EC600N_RESET_GPIO_Port, EC600N_RESET_Pin, EC600N_ACTIVE_STATE);
  s_ec600n_reset_active = true;
  s_ec600n_reset_until_ms = HAL_GetTick() + EC600N_RESET_PULSE_MS;
  s_ec600n_reset_count++;
}

bool esp32_link_consume_ec600n_reset(void)
{
  if (!s_ec600n_reinit_pending) {
    return false;
  }
  s_ec600n_reinit_pending = false;
  return true;
}

void esp32_link_process(uint32_t now_ms)
{
  /* 1. Drive PA4 (PING_ESP32): HIGH continuously when EC600N needs reset, else LOW */
  bool need_alert = EC600N_NeedsResetAlert();
  if (need_alert != s_last_alert_pin) {
    s_last_alert_pin = need_alert;
    HAL_GPIO_WritePin(PING_ESP32_GPIO_Port, PING_ESP32_Pin,
                      need_alert ? GPIO_PIN_SET : GPIO_PIN_RESET);
  }

  /* 2. Complete non-blocking reset pulses */
  if (s_esp32_reset_active && (int32_t)(now_ms - s_esp32_reset_until_ms) >= 0) {
    HAL_GPIO_WritePin(ESP32_RESET_GPIO_Port, ESP32_RESET_Pin, GPIO_PIN_SET);
    s_esp32_reset_active = false;
    ec600n_log("[ESP32_LINK] PA6 reset pulse done\r\n");
  }

  if (s_ec600n_reset_active && (int32_t)(now_ms - s_ec600n_reset_until_ms) >= 0) {
    HAL_GPIO_WritePin(EC600N_RESET_GPIO_Port, EC600N_RESET_Pin, EC600N_IDLE_STATE);
    s_ec600n_reset_active = false;
    s_ec600n_reinit_pending = true;
    ec600n_log("[ESP32_LINK] PA8 EC600N reset pulse done -> re-init modem\r\n");
  }

  /* 3. Handle HIGH pulse command from ESP32 on PA5 -> reset EC600N on PA8 */
  if (s_ec600n_cmd_pending) {
    s_ec600n_cmd_pending = false;
    ec600n_log("[ESP32_LINK] PA5 HIGH from ESP32 -> resetting EC600N (PA8)\r\n");
    esp32_link_trigger_ec600n_reset();
  }
}

uint32_t esp32_link_get_ec600n_reset_count(void) { return s_ec600n_reset_count; }

void HAL_GPIO_EXTI_Callback(uint16_t GPIO_Pin)
{
  if (GPIO_Pin != ESP32_STATUS_Pin) {
    return;
  }

  uint32_t now = HAL_GetTick();
  if ((uint32_t)(now - s_last_cmd_ms) < ESP32_CMD_COOLDOWN_MS) {
    return;
  }
  if (HAL_GPIO_ReadPin(ESP32_STATUS_GPIO_Port, ESP32_STATUS_Pin) == GPIO_PIN_SET) {
    s_last_cmd_ms = now;
    s_ec600n_cmd_pending = true;
  }
}
