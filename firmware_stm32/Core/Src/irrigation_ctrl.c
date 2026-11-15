/**
  ******************************************************************************
  * @file    irrigation_ctrl.c
  * @brief   Implementation of Irrigation Actuator Controller, Safety Interlock,
  *          and MQTT JSON Parser/Builder matching README_FIRMWARE_MQTT.md.
  ******************************************************************************
  */

#include "irrigation_ctrl.h"
#include "rtc.h"
#include <string.h>
#include <stdio.h>
#include <stdlib.h>
#include <ctype.h>
#include <math.h>

/* -------------------------------------------------------------------------- */
/* Static System State & Default Configuration                                */
/* -------------------------------------------------------------------------- */
static irrigation_system_state_t s_system = {
    .device_id    = EC600N_DEVICE_ID,
    .seq          = 100,
    .pump         = false,
    .tank_ok      = true,
    .control_mode = "manual",
    .rssi_dbm     = -67,
    .rows = {
        { .id = 1, .valve = false, .daily_l = 1.20f, .flow_lpm = 0.0f, .mode = ROW_MODE_IDLE },
        { .id = 2, .valve = false, .daily_l = 0.95f, .flow_lpm = 0.0f, .mode = ROW_MODE_IDLE },
        { .id = 3, .valve = false, .daily_l = 1.10f, .flow_lpm = 0.0f, .mode = ROW_MODE_IDLE }
    }
};

static irrigation_config_t s_config = {
    .scheduleHour      = { 6, 17 },
    .scheduleMinute    = { 0, 0 },
    .row1Mode          = "volume",
    .row1DurationSec   = 45,
    .targetL           = { 2.0f, 2.0f, 2.0f },
    .maxSeconds        = { 900, 900, 900 },
    .low               = { 35.0f, 38.0f },
    .high              = { 55.0f, 58.0f },
    .soakSeconds       = { 1800, 1800 },
    .vpdHot            = 1.5f,
    .vpdThresholdBoost = 8.0f,
    .vpdVolumeBoost    = 0.35f,
    .soilDry           = { 3100, 3100, 3100, 3100 },
    .soilWet           = { 1250, 1250, 1250, 1250 },
    .floatLowLevel     = true,
    .flowCalPulsesPerL = { 450, 450, 450 },
    .noFlowDelaySec    = 5
};

/* Event notification callback */
static irrigation_event_cb_t s_event_callback = NULL;

/* Row 1 schedule and timer tracking */
static int   s_row1_last_triggered_hour = -1;
static int   s_row1_last_triggered_min  = -1;
static float s_row1_elapsed_sec         = 0.0f;
static float s_row1_start_l             = 0.0f;

/* Row 2 timer and soak tracking */
static float s_row2_elapsed_sec         = 0.0f;
static float s_row2_start_l             = 0.0f;
static float s_row2_soak_sec            = 0.0f;
static float s_row2_low_confirm_sec     = 0.0f;
static float s_row2_high_confirm_sec    = 0.0f;

/* Row 3 timer and soak tracking */
static float s_row3_elapsed_sec         = 0.0f;
static float s_row3_start_l             = 0.0f;
static float s_row3_soak_sec            = 0.0f;
static float s_row3_low_confirm_sec     = 0.0f;
static float s_row3_high_confirm_sec    = 0.0f;

void irrigation_set_event_callback(irrigation_event_cb_t cb)
{
    s_event_callback = cb;
}

/* -------------------------------------------------------------------------- */
/* Mode string helper                                                         */
/* -------------------------------------------------------------------------- */
static const char* row_mode_to_string(irrigation_row_mode_t m)
{
    switch (m) {
        case ROW_MODE_MANUAL:       return "manual";
        case ROW_MODE_AUTO:         return "auto";
        case ROW_MODE_SOAKING:      return "soaking";
        case ROW_MODE_FAULT_LOCKED: return "fault_locked";
        case ROW_MODE_IDLE:
        default:                    return "idle";
    }
}

/* -------------------------------------------------------------------------- */
/* Safety Interlock Checkers                                                  */
/* -------------------------------------------------------------------------- */
uint8_t irrigation_get_open_valves_count(bool v1, bool v2, bool v3)
{
    uint8_t count = 0;
    if (v1) count++;
    if (v2) count++;
    if (v3) count++;
    return count;
}

bool irrigation_is_pump_allowed(bool v1, bool v2, bool v3)
{
    /* Motor pump is ONLY allowed if tank has water AND 1, 2, or 3 valves are open */
    if (!s_system.tank_ok) return false;
    uint8_t count = irrigation_get_open_valves_count(v1, v2, v3);
    return (count >= 1 && count <= 3);
}

/* -------------------------------------------------------------------------- */
/* Hardware Actuator Control & Interlock Engine                               */
/* -------------------------------------------------------------------------- */
void irrigation_init(void)
{
    /* Initialize all outputs to LOW (all off/closed) */
    HAL_GPIO_WritePin(motor_GPIO_Port, motor_Pin, GPIO_PIN_RESET);
    HAL_GPIO_WritePin(valve1_GPIO_Port, valve1_Pin, GPIO_PIN_RESET);
    HAL_GPIO_WritePin(valve2_GPIO_Port, valve2_Pin, GPIO_PIN_RESET);
    HAL_GPIO_WritePin(valve3_GPIO_Port, valve3_Pin, GPIO_PIN_RESET);

    s_system.pump = false;
    for (int i = 0; i < IRRIGATION_ROW_COUNT; i++) {
        s_system.rows[i].valve = false;
        s_system.rows[i].flow_lpm = 0.0f;
        s_system.rows[i].mode = ROW_MODE_IDLE;
    }

    ec600n_log("[IRRIGATION] Initialized: Pump(PB4)=OFF, Valves(PB5,PB8,PB9)=OFF, Device='%s'\r\n",
               s_system.device_id);
}

void irrigation_emergency_stop(void)
{
    /* Rule 4: Stop pump FIRST before closing valves */
    HAL_GPIO_WritePin(motor_GPIO_Port, motor_Pin, GPIO_PIN_RESET);
    s_system.pump = false;

    /* Close all solenoid valves */
    HAL_GPIO_WritePin(valve1_GPIO_Port, valve1_Pin, GPIO_PIN_RESET);
    HAL_GPIO_WritePin(valve2_GPIO_Port, valve2_Pin, GPIO_PIN_RESET);
    HAL_GPIO_WritePin(valve3_GPIO_Port, valve3_Pin, GPIO_PIN_RESET);

    for (int i = 0; i < IRRIGATION_ROW_COUNT; i++) {
        s_system.rows[i].valve = false;
        s_system.rows[i].flow_lpm = 0.0f;
        s_system.rows[i].mode = ROW_MODE_IDLE;
    }

    strncpy(s_system.control_mode, "manual", sizeof(s_system.control_mode) - 1);
    ec600n_log("[IRRIGATION SAFETY] EMERGENCY STOP: Pump & all valves deactivated!\r\n");
}

bool irrigation_set_row_valve(uint8_t row, bool open)
{
    if (row < 1 || row > IRRIGATION_ROW_COUNT) return false;

    GPIO_TypeDef *port = NULL;
    uint16_t pin = 0;

    if (row == 1) { port = valve1_GPIO_Port; pin = valve1_Pin; }
    else if (row == 2) { port = valve2_GPIO_Port; pin = valve2_Pin; }
    else if (row == 3) { port = valve3_GPIO_Port; pin = valve3_Pin; }

    if (port != NULL) {
        HAL_GPIO_WritePin(port, pin, open ? GPIO_PIN_SET : GPIO_PIN_RESET);
    }

    s_system.rows[row - 1].valve = open;
    s_system.rows[row - 1].flow_lpm = (open && s_system.pump) ? 1.8f : 0.0f;

    ec600n_log("[IRRIGATION] Row %u Valve -> %s (flow: %.1f L/min)\r\n",
               row, open ? "OPEN" : "CLOSED", s_system.rows[row - 1].flow_lpm);

    /* SAFETY INTERLOCK ENFORCEMENT:
     * If closing valve causes ALL valves to be closed while pump is running,
     * immediately shut down the pump to prevent dead-head pipe burst!
     */
    if (!open && s_system.pump) {
        bool any_open = (s_system.rows[0].valve || s_system.rows[1].valve || s_system.rows[2].valve);
        if (!any_open) {
            ec600n_log("[IRRIGATION SAFETY] All valves closed! Auto-stopping pump PB4.\r\n");
            irrigation_set_pump(false);
        }
    }

    return true;
}

bool irrigation_set_pump(bool on)
{
    if (on) {
        /* Check Interlock: must have water in tank and at least 1 open valve */
        bool any_open = (s_system.rows[0].valve || s_system.rows[1].valve || s_system.rows[2].valve);
        if (!s_system.tank_ok) {
            ec600n_log("[IRRIGATION SAFETY] Pump start denied: Water tank is EMPTY!\r\n");
            return false;
        }
        if (!any_open) {
            ec600n_log("[IRRIGATION SAFETY] Pump start denied: All valves are closed!\r\n");
            return false;
        }

        HAL_GPIO_WritePin(motor_GPIO_Port, motor_Pin, GPIO_PIN_SET);
        s_system.pump = true;

        /* Update flow for open valves */
        for (int i = 0; i < IRRIGATION_ROW_COUNT; i++) {
            if (s_system.rows[i].valve) {
                s_system.rows[i].flow_lpm = 1.8f;
            }
        }
        ec600n_log("[IRRIGATION] Motor Pump (PB4) -> STARTED\r\n");
    } else {
        HAL_GPIO_WritePin(motor_GPIO_Port, motor_Pin, GPIO_PIN_RESET);
        s_system.pump = false;
        for (int i = 0; i < IRRIGATION_ROW_COUNT; i++) {
            s_system.rows[i].flow_lpm = 0.0f;
        }
        ec600n_log("[IRRIGATION] Motor Pump (PB4) -> STOPPED\r\n");
    }
    return true;
}

void irrigation_set_control_mode(const char *mode)
{
    if (mode == NULL) return;
    if (strcmp(mode, "auto") == 0) {
        strncpy(s_system.control_mode, "auto", sizeof(s_system.control_mode) - 1);
        s_row2_low_confirm_sec  = 0.0f;
        s_row2_high_confirm_sec = 0.0f;
        s_row3_low_confirm_sec  = 0.0f;
        s_row3_high_confirm_sec = 0.0f;
        /* Close any valves that were left open in manual mode before entering AUTO */
        bool any_auto_open = false;
        for (int i = 0; i < IRRIGATION_ROW_COUNT; i++) {
            if (s_system.rows[i].mode == ROW_MODE_MANUAL) {
                irrigation_set_row_valve(i + 1, false);
                s_system.rows[i].mode = ROW_MODE_IDLE;
            } else if (s_system.rows[i].valve) {
                any_auto_open = true;
            }
        }
        if (!any_auto_open && s_system.pump) {
            irrigation_set_pump(false);
        }
        ec600n_log("[IRRIGATION] Control Mode changed to AUTO\r\n");
    } else if (strcmp(mode, "manual") == 0) {
        strncpy(s_system.control_mode, "manual", sizeof(s_system.control_mode) - 1);
        s_row2_low_confirm_sec  = 0.0f;
        s_row2_high_confirm_sec = 0.0f;
        s_row3_low_confirm_sec  = 0.0f;
        s_row3_high_confirm_sec = 0.0f;
        /* In manual mode, stop any automatic pump/valves */
        irrigation_set_pump(false);
        for (int i = 0; i < IRRIGATION_ROW_COUNT; i++) {
            if (s_system.rows[i].mode == ROW_MODE_AUTO) {
                irrigation_set_row_valve(i + 1, false);
                s_system.rows[i].mode = ROW_MODE_IDLE;
            }
        }
        ec600n_log("[IRRIGATION] Control Mode changed to MANUAL\r\n");
    }
}

void irrigation_set_tank_ok(bool ok)
{
    s_system.tank_ok = ok;
    if (!ok && s_system.pump) {
        ec600n_log("[IRRIGATION SAFETY] Tank empty detected! Shutting off pump.\r\n");
        irrigation_set_pump(false);
    }
}

void irrigation_clear_fault(void)
{
    for (int i = 0; i < IRRIGATION_ROW_COUNT; i++) {
        if (s_system.rows[i].mode == ROW_MODE_FAULT_LOCKED) {
            s_system.rows[i].mode = ROW_MODE_IDLE;
        }
    }
    ec600n_log("[IRRIGATION] Fault cleared on all rows\r\n");
}

void irrigation_get_system_state(irrigation_system_state_t *state)
{
    if (state != NULL) {
        *state = s_system;
    }
}

const irrigation_config_t* irrigation_get_config(void)
{
    return &s_config;
}

void irrigation_get_state(irrigation_state_t *state)
{
    if (state != NULL) {
        state->pump   = s_system.pump;
        state->valve1 = s_system.rows[0].valve;
        state->valve2 = s_system.rows[1].valve;
        state->valve3 = s_system.rows[2].valve;
    }
}

irrigation_status_t irrigation_apply_state(const irrigation_state_t *target, irrigation_state_t *actual)
{
    if (target == NULL) return IRRIGATION_ERR_PARAM;

    /* Hydraulic Sequencing:
     * 1. Open requested valves first
     */
    irrigation_set_row_valve(1, target->valve1);
    irrigation_set_row_valve(2, target->valve2);
    irrigation_set_row_valve(3, target->valve3);

    /* 2. Apply pump state through safety interlock */
    bool ok = irrigation_set_pump(target->pump);

    if (actual != NULL) {
        irrigation_get_state(actual);
    }

    return (target->pump && !ok) ? IRRIGATION_WARN_INTERLOCK_TRIPPED : IRRIGATION_OK;
}

irrigation_status_t irrigation_set_state(bool pump, bool v1, bool v2, bool v3)
{
    irrigation_state_t t = { .pump = pump, .valve1 = v1, .valve2 = v2, .valve3 = v3 };
    return irrigation_apply_state(&t, NULL);
}

/* -------------------------------------------------------------------------- */
/* Science, Physics & Calibration Helpers                                     */
/* -------------------------------------------------------------------------- */
float irrigation_calc_vpd(float temp_c, float rh_pct)
{
    /* Saturated vapor pressure es (kPa) */
    float es = 0.6108f * expf((17.27f * temp_c) / (temp_c + 237.3f));
    /* Actual vapor pressure ea (kPa) */
    float ea = es * (rh_pct / 100.0f);
    float vpd = es - ea;
    return (vpd < 0.0f) ? 0.0f : vpd;
}

float irrigation_calc_soil_pct(uint8_t sensor_idx, uint16_t adc_raw)
{
    if (sensor_idx >= IRRIGATION_SOIL_SENSOR_COUNT) return 0.0f;

    uint16_t dry = s_config.soilDry[sensor_idx];
    uint16_t wet = s_config.soilWet[sensor_idx];

    if (dry <= wet) return 0.0f;
    if (adc_raw >= dry) return 0.0f;
    if (adc_raw <= wet) return 100.0f;

    float pct = (float)(dry - adc_raw) * 100.0f / (float)(dry - wet);
    if (pct < 0.0f) pct = 0.0f;
    if (pct > 100.0f) pct = 100.0f;
    return pct;
}

void irrigation_step_physics(uint32_t delta_ms, const float soil_pct[4], float temp_c, float rh_pct)
{
    float dt_sec = (float)delta_ms / 1000.0f;

    /* 1. Integrate water volume and set flow rate for active valves */
    if (s_system.pump) {
        for (int i = 0; i < IRRIGATION_ROW_COUNT; i++) {
            if (s_system.rows[i].valve) {
                s_system.rows[i].flow_lpm = 1.8f;
                float added_l = (s_system.rows[i].flow_lpm / 60.0f) * dt_sec;
                s_system.rows[i].daily_l += added_l;
            } else {
                s_system.rows[i].flow_lpm = 0.0f;
            }
        }
    } else {
        for (int i = 0; i < IRRIGATION_ROW_COUNT; i++) {
            s_system.rows[i].flow_lpm = 0.0f;
        }
    }

    /* 2. Evaluate AUTO MODE logic if active and tank is not empty */
    if (strcmp(s_system.control_mode, "auto") == 0 && s_system.tank_ok) {
        /* ------------------------------------------------------------------ */
        /* HÀNG A (Row 1): Tưới theo lịch thời gian thực RTC (Schedule)        */
        /* ------------------------------------------------------------------ */
        RTC_TimeTypeDef sTime = {0};
        RTC_DateTypeDef sDate = {0};
        if (rtc_get_time_date(&sTime, &sDate)) {
            bool slot0_match = (sTime.Hours == s_config.scheduleHour[0] && sTime.Minutes == s_config.scheduleMinute[0]);
            bool slot1_match = (sTime.Hours == s_config.scheduleHour[1] && sTime.Minutes == s_config.scheduleMinute[1]);

            if (slot0_match || slot1_match) {
                if (s_row1_last_triggered_min != sTime.Minutes || s_row1_last_triggered_hour != sTime.Hours) {
                    s_row1_last_triggered_hour = sTime.Hours;
                    s_row1_last_triggered_min  = sTime.Minutes;

                    if (s_system.rows[0].mode != ROW_MODE_FAULT_LOCKED && !s_system.rows[0].valve) {
                        s_system.rows[0].mode = ROW_MODE_AUTO;
                        s_row1_elapsed_sec = 0.0f;
                        s_row1_start_l = s_system.rows[0].daily_l;
                        irrigation_set_row_valve(1, true);
                        if (!s_system.pump) irrigation_set_pump(true);

                        ec600n_log("[AUTO SCHED] Hang A bat dau tuoi theo lich (%02u:%02u, mode: %s)\r\n",
                                   sTime.Hours, sTime.Minutes, s_config.row1Mode);

                        irrigation_event_info_t ev;
                        memset(&ev, 0, sizeof(ev));
                        strncpy(ev.type, "auto_start", sizeof(ev.type) - 1);
                        ev.row = 1;
                        snprintf(ev.reason, sizeof(ev.reason), "Lich tuoi Hang A: %02u:%02u (%s)",
                                 sTime.Hours, sTime.Minutes, s_config.row1Mode);
                        ev.has_reason = true;
                        if (s_event_callback) s_event_callback(&ev);
                    }
                }
            }
        }

        /* Check stop conditions for Row 1 running in AUTO */
        if (s_system.rows[0].mode == ROW_MODE_AUTO && s_system.rows[0].valve) {
            s_row1_elapsed_sec += dt_sec;
            bool stop_row1 = false;
            char stop_reason[64] = "Hang A hoan tat";

            if (strcmp(s_config.row1Mode, "duration") == 0) {
                if (s_row1_elapsed_sec >= (float)s_config.row1DurationSec) {
                    stop_row1 = true;
                    snprintf(stop_reason, sizeof(stop_reason), "Hang A dat thoi gian (%u s)",
                             s_config.row1DurationSec);
                }
            } else { /* volume mode */
                if ((s_system.rows[0].daily_l - s_row1_start_l) >= s_config.targetL[0]) {
                    stop_row1 = true;
                    snprintf(stop_reason, sizeof(stop_reason), "Hang A dat the tich (%.2f L)",
                             s_config.targetL[0]);
                }
            }

            if (s_config.maxSeconds[0] > 0 && s_row1_elapsed_sec >= (float)s_config.maxSeconds[0]) {
                stop_row1 = true;
                snprintf(stop_reason, sizeof(stop_reason), "Hang A vuot thoi gian toi da (%u s)",
                         s_config.maxSeconds[0]);
            }

            if (stop_row1) {
                irrigation_set_row_valve(1, false);
                s_system.rows[0].mode = ROW_MODE_IDLE;
                ec600n_log("[AUTO SCHED] %s\r\n", stop_reason);

                irrigation_event_info_t ev;
                memset(&ev, 0, sizeof(ev));
                strncpy(ev.type, "target_volume", sizeof(ev.type) - 1);
                ev.row = 1;
                ev.has_liters = true;
                ev.liters = s_system.rows[0].daily_l;
                strncpy(ev.reason, stop_reason, sizeof(ev.reason) - 1);
                ev.has_reason = true;
                if (s_event_callback) s_event_callback(&ev);
            }
        }

        /* ------------------------------------------------------------------ */
        /* HÀNG B (Row 2): Cảm biến độ ẩm đất B (S1 + S2)                      */
        /* ------------------------------------------------------------------ */
        if (s_system.rows[1].mode == ROW_MODE_SOAKING) {
            s_row2_soak_sec += dt_sec;
            if (s_row2_soak_sec >= (float)s_config.soakSeconds[0]) {
                s_system.rows[1].mode = ROW_MODE_IDLE;
                s_row2_soak_sec = 0.0f;
                ec600n_log("[AUTO] Hang B ket thuc ngam nuoc (soak), tro ve IDLE\r\n");
            }
        }

        if (soil_pct != NULL && s_system.rows[1].mode != ROW_MODE_FAULT_LOCKED && s_system.rows[1].mode != ROW_MODE_SOAKING) {
            float avg_b = (soil_pct[0] <= 0.5f && soil_pct[1] >= 20.0f) ? soil_pct[1] :
                          (soil_pct[1] <= 0.5f && soil_pct[0] >= 20.0f) ? soil_pct[0] :
                          ((soil_pct[0] + soil_pct[1]) / 2.0f);
            if (!s_system.rows[1].valve) {
                if (avg_b < s_config.low[0]) {
                    s_row2_low_confirm_sec += dt_sec;
                    if (s_row2_low_confirm_sec >= 2.0f) {
                        s_row2_low_confirm_sec = 0.0f;
                        s_row2_high_confirm_sec = 0.0f;
                        s_system.rows[1].mode = ROW_MODE_AUTO;
                        s_row2_elapsed_sec = 0.0f;
                        s_row2_start_l = s_system.rows[1].daily_l;
                        irrigation_set_row_valve(2, true);
                        if (!s_system.pump) irrigation_set_pump(true);

                        irrigation_event_info_t ev;
                        memset(&ev, 0, sizeof(ev));
                        strncpy(ev.type, "auto_start", sizeof(ev.type) - 1);
                        ev.row = 2;
                        snprintf(ev.reason, sizeof(ev.reason), "AUTO Hang B: am TB %.1f%% < %.1f%%", avg_b, s_config.low[0]);
                        ev.has_reason = true;
                        if (s_event_callback) s_event_callback(&ev);
                    }
                } else {
                    s_row2_low_confirm_sec = 0.0f;
                }
            }
        }

        if (s_system.rows[1].mode == ROW_MODE_AUTO && s_system.rows[1].valve) {
            s_row2_elapsed_sec += dt_sec;
            float avg_b = 50.0f;
            if (soil_pct != NULL) {
                avg_b = (soil_pct[0] <= 0.5f && soil_pct[1] >= 20.0f) ? soil_pct[1] :
                        (soil_pct[1] <= 0.5f && soil_pct[0] >= 20.0f) ? soil_pct[0] :
                        ((soil_pct[0] + soil_pct[1]) / 2.0f);
            }
            bool stop_row2 = false;
            char stop_reason[64] = "Hang B hoan tat";

            if (avg_b >= s_config.high[0]) {
                s_row2_high_confirm_sec += dt_sec;
                if (s_row2_high_confirm_sec >= 1.5f) {
                    stop_row2 = true;
                    snprintf(stop_reason, sizeof(stop_reason), "Dat nguong am cao (%.1f%% >= %.1f%%)", avg_b, s_config.high[0]);
                }
            } else {
                s_row2_high_confirm_sec = 0.0f;
            }

            if (!stop_row2 && (s_system.rows[1].daily_l - s_row2_start_l) >= s_config.targetL[1]) {
                stop_row2 = true;
                snprintf(stop_reason, sizeof(stop_reason), "Dat the tich muc tieu (%.2f L)", s_config.targetL[1]);
            } else if (!stop_row2 && s_config.maxSeconds[1] > 0 && s_row2_elapsed_sec >= (float)s_config.maxSeconds[1]) {
                stop_row2 = true;
                snprintf(stop_reason, sizeof(stop_reason), "Vuot thoi gian toi da (%u s)", s_config.maxSeconds[1]);
            }

            if (stop_row2) {
                s_row2_high_confirm_sec = 0.0f;
                s_row2_low_confirm_sec = 0.0f;
                irrigation_set_row_valve(2, false);
                s_system.rows[1].mode = ROW_MODE_SOAKING;
                s_row2_soak_sec = 0.0f;
                ec600n_log("[AUTO] Hang B dung tuoi: %s\r\n", stop_reason);

                irrigation_event_info_t ev;
                memset(&ev, 0, sizeof(ev));
                strncpy(ev.type, (avg_b >= s_config.high[0]) ? "soil_high" : "target_volume", sizeof(ev.type) - 1);
                ev.row = 2;
                ev.has_liters = true;
                ev.liters = s_system.rows[1].daily_l;
                strncpy(ev.reason, stop_reason, sizeof(ev.reason) - 1);
                ev.has_reason = true;
                if (s_event_callback) s_event_callback(&ev);
            }
        }

        /* ------------------------------------------------------------------ */
        /* HÀNG C (Row 3): Cảm biến độ ẩm đất C (S3 + S4) + Bù VPD Khí hậu     */
        /* ------------------------------------------------------------------ */
        if (s_system.rows[2].mode == ROW_MODE_SOAKING) {
            s_row3_soak_sec += dt_sec;
            if (s_row3_soak_sec >= (float)s_config.soakSeconds[1]) {
                s_system.rows[2].mode = ROW_MODE_IDLE;
                s_row3_soak_sec = 0.0f;
                ec600n_log("[AUTO] Hang C ket thuc ngam nuoc (soak), tro ve IDLE\r\n");
            }
        }

        float vpd = irrigation_calc_vpd(temp_c, rh_pct);
        float boost = (vpd >= s_config.vpdHot) ? s_config.vpdThresholdBoost : 0.0f;
        float vol_mult = (vpd >= s_config.vpdHot) ? (1.0f + s_config.vpdVolumeBoost) : 1.0f;
        float target_c_eff = s_config.targetL[2] * vol_mult;

        if (soil_pct != NULL && s_system.rows[2].mode != ROW_MODE_FAULT_LOCKED && s_system.rows[2].mode != ROW_MODE_SOAKING) {
            float avg_c = (soil_pct[2] <= 0.5f && soil_pct[3] >= 20.0f) ? soil_pct[3] :
                          (soil_pct[3] <= 0.5f && soil_pct[2] >= 20.0f) ? soil_pct[2] :
                          ((soil_pct[2] + soil_pct[3]) / 2.0f);
            if (!s_system.rows[2].valve) {
                if (avg_c < (s_config.low[1] + boost)) {
                    s_row3_low_confirm_sec += dt_sec;
                    if (s_row3_low_confirm_sec >= 2.0f) {
                        s_row3_low_confirm_sec = 0.0f;
                        s_row3_high_confirm_sec = 0.0f;
                        s_system.rows[2].mode = ROW_MODE_AUTO;
                        s_row3_elapsed_sec = 0.0f;
                        s_row3_start_l = s_system.rows[2].daily_l;
                        irrigation_set_row_valve(3, true);
                        if (!s_system.pump) irrigation_set_pump(true);

                        irrigation_event_info_t ev;
                        memset(&ev, 0, sizeof(ev));
                        strncpy(ev.type, "auto_start", sizeof(ev.type) - 1);
                        ev.row = 3;
                        snprintf(ev.reason, sizeof(ev.reason), "AUTO Hang C (VPD %.2f): am TB %.1f%% < %.1f%%",
                                 vpd, avg_c, s_config.low[1] + boost);
                        ev.has_reason = true;
                        if (s_event_callback) s_event_callback(&ev);
                    }
                } else {
                    s_row3_low_confirm_sec = 0.0f;
                }
            }
        }

        if (s_system.rows[2].mode == ROW_MODE_AUTO && s_system.rows[2].valve) {
            s_row3_elapsed_sec += dt_sec;
            float avg_c = 50.0f;
            if (soil_pct != NULL) {
                avg_c = (soil_pct[2] <= 0.5f && soil_pct[3] >= 20.0f) ? soil_pct[3] :
                        (soil_pct[3] <= 0.5f && soil_pct[2] >= 20.0f) ? soil_pct[2] :
                        ((soil_pct[2] + soil_pct[3]) / 2.0f);
            }
            bool stop_row3 = false;
            char stop_reason[64] = "Hang C hoan tat";

            if (avg_c >= (s_config.high[1] + boost)) {
                s_row3_high_confirm_sec += dt_sec;
                if (s_row3_high_confirm_sec >= 1.5f) {
                    stop_row3 = true;
                    snprintf(stop_reason, sizeof(stop_reason), "Dat nguong am cao (%.1f%% >= %.1f%%)", avg_c, s_config.high[1] + boost);
                }
            } else {
                s_row3_high_confirm_sec = 0.0f;
            }

            if (!stop_row3 && (s_system.rows[2].daily_l - s_row3_start_l) >= target_c_eff) {
                stop_row3 = true;
                snprintf(stop_reason, sizeof(stop_reason), "Dat the tich muc tieu (%.2f L)", target_c_eff);
            } else if (!stop_row3 && s_config.maxSeconds[2] > 0 && s_row3_elapsed_sec >= (float)s_config.maxSeconds[2]) {
                stop_row3 = true;
                snprintf(stop_reason, sizeof(stop_reason), "Vuot thoi gian toi da (%u s)", s_config.maxSeconds[2]);
            }

            if (stop_row3) {
                s_row3_high_confirm_sec = 0.0f;
                s_row3_low_confirm_sec = 0.0f;
                irrigation_set_row_valve(3, false);
                s_system.rows[2].mode = ROW_MODE_SOAKING;
                s_row3_soak_sec = 0.0f;
                ec600n_log("[AUTO] Hang C dung tuoi: %s\r\n", stop_reason);

                irrigation_event_info_t ev;
                memset(&ev, 0, sizeof(ev));
                strncpy(ev.type, (avg_c >= (s_config.high[1] + boost)) ? "soil_high" : "target_volume", sizeof(ev.type) - 1);
                ev.row = 3;
                ev.has_liters = true;
                ev.liters = s_system.rows[2].daily_l;
                strncpy(ev.reason, stop_reason, sizeof(ev.reason) - 1);
                ev.has_reason = true;
                if (s_event_callback) s_event_callback(&ev);
            }
        }

        /* ------------------------------------------------------------------ */
        /* ĐỒNG BỘ ĐỘNG CƠ BƠM: TẮT BƠM KHI TẤT CẢ CÁC VAN ĐỀU ĐÃ ĐÓNG       */
        /* ------------------------------------------------------------------ */
        bool any_valve = (s_system.rows[0].valve || s_system.rows[1].valve || s_system.rows[2].valve);
        if (s_system.pump && !any_valve) {
            irrigation_set_pump(false);
            ec600n_log("[AUTO] Tat ca cac van deu da dong -> Tat bom (Safety Interlock)\r\n");

            irrigation_event_info_t ev;
            memset(&ev, 0, sizeof(ev));
            strncpy(ev.type, "pump_off", sizeof(ev.type) - 1);
            ev.row = 0;
            if (s_event_callback) s_event_callback(&ev);
        }
    }
}

/* -------------------------------------------------------------------------- */
/* Time & RTC Clock Synchronization                                           */
/* -------------------------------------------------------------------------- */
void irrigation_set_rtc_epoch(uint32_t epoch)
{
    rtc_set_epoch(epoch, 7);
    ec600n_log("[IRRIGATION RTC] Hardware RTC synchronized to epoch %lu (UTC+7)\r\n", epoch);
}

void irrigation_set_rtc_iso(const char *iso_str)
{
    if (rtc_set_iso(iso_str)) {
        ec600n_log("[IRRIGATION RTC] Hardware RTC synchronized to ISO: %s\r\n", iso_str);
    }
}

void irrigation_sync_time_from_ec600n(const ec600n_time_t *time)
{
    if (time == NULL) return;
    if (time->year < 2024) {
        ec600n_log("[IRRIGATION RTC] Cellular time not ready yet (year=%u), skipping sync\r\n", time->year);
        return;
    }
    rtc_set_datetime(time->year, time->month, time->day,
                     time->hour, time->minute, time->second);
    ec600n_log("[IRRIGATION RTC] Hardware RTC synchronized to network clock: %04u-%02u-%02u %02u:%02u:%02u\r\n",
               time->year, time->month, time->day, time->hour, time->minute, time->second);
}

void irrigation_get_iso_timestamp(char *buf, size_t max_len)
{
    rtc_get_iso_str(buf, max_len);
}

void irrigation_get_rtc_time_str(char *buf, size_t max_len)
{
    rtc_get_time_str(buf, max_len);
}

/* -------------------------------------------------------------------------- */
/* Lightweight JSON Parser Helpers                                            */
/* -------------------------------------------------------------------------- */
static const char* json_find_key(const char *src, const char *key)
{
    if (!src || !key) return NULL;
    const char *p = src;
    size_t klen = strlen(key);

    while ((p = strstr(p, key)) != NULL) {
        bool left_ok = (p == src) || (*(p - 1) == '\"') || (*(p - 1) == ' ') || (*(p - 1) == '{') || (*(p - 1) == ',');
        if (left_ok) {
            const char *end = p + klen;
            if (*end == '\"') end++;
            while (*end && isspace((unsigned char)*end)) end++;
            if (*end == ':') {
                return end + 1;
            }
        }
        p += klen;
    }
    return NULL;
}

static bool json_parse_string(const char *src, const char *key, char *out, size_t max_len)
{
    const char *val = json_find_key(src, key);
    if (!val) return false;
    while (*val && (isspace((unsigned char)*val) || *val == '\"')) val++;
    size_t idx = 0;
    while (*val && *val != '\"' && *val != ',' && *val != '}' && !isspace((unsigned char)*val) && idx + 1 < max_len) {
        out[idx++] = *val++;
    }
    out[idx] = '\0';
    return (idx > 0);
}

static bool json_parse_int(const char *src, const char *key, int *out)
{
    const char *val = json_find_key(src, key);
    if (!val) return false;
    while (*val && (isspace((unsigned char)*val) || *val == '\"')) val++;
    if (isdigit((unsigned char)*val) || *val == '-') {
        *out = atoi(val);
        return true;
    }
    return false;
}

static bool json_parse_uint32(const char *src, const char *key, uint32_t *out)
{
    const char *val = json_find_key(src, key);
    if (!val) return false;
    while (*val && (isspace((unsigned char)*val) || *val == '\"')) val++;
    if (isdigit((unsigned char)*val)) {
        *out = (uint32_t)strtoul(val, NULL, 10);
        return true;
    }
    return false;
}

static bool json_parse_float(const char *src, const char *key, float *out)
{
    const char *val = json_find_key(src, key);
    if (!val) return false;
    while (*val && (isspace((unsigned char)*val) || *val == '\"')) val++;
    if (isdigit((unsigned char)*val) || *val == '-' || *val == '.') {
        *out = (float)atof(val);
        return true;
    }
    return false;
}

static uint8_t json_parse_float_array(const char *src, const char *key, float *arr, uint8_t max_items)
{
    const char *val = json_find_key(src, key);
    if (!val) return 0;
    const char *b = strchr(val, '[');
    if (!b) return 0;
    b++;
    uint8_t count = 0;
    while (*b && *b != ']' && count < max_items) {
        while (*b && (isspace((unsigned char)*b) || *b == ',')) b++;
        if (*b == ']') break;
        arr[count++] = (float)atof(b);
        while (*b && *b != ',' && *b != ']') b++;
    }
    return count;
}

static uint8_t json_parse_uint8_array(const char *src, const char *key, uint8_t *arr, uint8_t max_items)
{
    const char *val = json_find_key(src, key);
    if (!val) return 0;
    const char *b = strchr(val, '[');
    if (!b) return 0;
    b++;
    uint8_t count = 0;
    while (*b && *b != ']' && count < max_items) {
        while (*b && (isspace((unsigned char)*b) || *b == ',')) b++;
        if (*b == ']') break;
        arr[count++] = (uint8_t)atoi(b);
        while (*b && *b != ',' && *b != ']') b++;
    }
    return count;
}

static uint8_t json_parse_uint16_array(const char *src, const char *key, uint16_t *arr, uint8_t max_items)
{
    const char *val = json_find_key(src, key);
    if (!val) return 0;
    const char *b = strchr(val, '[');
    if (!b) return 0;
    b++;
    uint8_t count = 0;
    while (*b && *b != ']' && count < max_items) {
        while (*b && (isspace((unsigned char)*b) || *b == ',')) b++;
        if (*b == ']') break;
        arr[count++] = (uint16_t)atoi(b);
        while (*b && *b != ',' && *b != ']') b++;
    }
    return count;
}

/* -------------------------------------------------------------------------- */
/* MQTT /command Handler (README_FIRMWARE_MQTT.md Section 5)                   */
/* -------------------------------------------------------------------------- */
bool irrigation_handle_command(const char *json_cmd, irrigation_event_info_t *event_out)
{
    if (json_cmd == NULL) return false;

    char action[32] = {0};
    if (!json_parse_string(json_cmd, "action", action, sizeof(action))) {
        ec600n_log("[IRRIGATION] Received command without 'action' key: %s\r\n", json_cmd);
        return false;
    }

    ec600n_log("[IRRIGATION CMD] Action: '%s'\r\n", action);

    if (event_out) {
        memset(event_out, 0, sizeof(irrigation_event_info_t));
    }

    int row = 0;
    json_parse_int(json_cmd, "row", &row);

    /* 1. action: "start" (row 1, 2, 3) */
    if (strcmp(action, "start") == 0 && row >= 1 && row <= 3) {
        if (!s_system.tank_ok) {
            ec600n_log("[IRRIGATION SAFETY] Bon can -> Tu choi mo van %d!\r\n", row);
            if (event_out) {
                strncpy(event_out->type, "tank_empty", sizeof(event_out->type) - 1);
                event_out->row = 0;
                strncpy(event_out->reason, "Bon dang can -> Tu choi mo van", sizeof(event_out->reason) - 1);
                event_out->has_reason = true;
            }
            return true;
        }

        s_system.rows[row - 1].mode = ROW_MODE_MANUAL;
        irrigation_set_row_valve((uint8_t)row, true);

        if (event_out) {
            strncpy(event_out->type, "manual_start", sizeof(event_out->type) - 1);
            event_out->row = (uint8_t)row;
        }
        return true;
    }

    /* 2. action: "stop" (row 1, 2, 3) */
    else if (strcmp(action, "stop") == 0 && row >= 1 && row <= 3) {
        s_system.rows[row - 1].mode = ROW_MODE_IDLE;
        irrigation_set_row_valve((uint8_t)row, false);

        if (event_out) {
            strncpy(event_out->type, "manual_stop", sizeof(event_out->type) - 1);
            event_out->row = (uint8_t)row;
        }
        return true;
    }

    /* 3. action: "pump_on" */
    else if (strcmp(action, "pump_on") == 0) {
        if (!s_system.tank_ok) {
            ec600n_log("[IRRIGATION SAFETY] Bon can -> Tu choi bat bom!\r\n");
            if (event_out) {
                strncpy(event_out->type, "tank_empty", sizeof(event_out->type) - 1);
                event_out->row = 0;
                strncpy(event_out->reason, "Bon dang can -> Tu choi bat bom", sizeof(event_out->reason) - 1);
                event_out->has_reason = true;
            }
            return true;
        }

        bool any_valve = (s_system.rows[0].valve || s_system.rows[1].valve || s_system.rows[2].valve);
        if (!any_valve) {
            ec600n_log("[IRRIGATION SAFETY] Ca 3 van deu dong -> Tu choi bat bom (Safety Interlock)!\r\n");
            if (event_out) {
                strncpy(event_out->type, "ERROR_NO_FLOW", sizeof(event_out->type) - 1);
                event_out->row = 0;
                strncpy(event_out->reason, "Tu choi bat bom: Khong co van nao mo (Safety Interlock)", sizeof(event_out->reason) - 1);
                event_out->has_reason = true;
            }
            return true;
        }

        irrigation_set_pump(true);
        if (event_out) {
            strncpy(event_out->type, "pump_on", sizeof(event_out->type) - 1);
            event_out->row = 0;
        }
        return true;
    }

    /* 4. action: "pump_off" */
    else if (strcmp(action, "pump_off") == 0) {
        irrigation_set_pump(false);
        if (event_out) {
            strncpy(event_out->type, "pump_off", sizeof(event_out->type) - 1);
            event_out->row = 0;
        }
        return true;
    }

    /* 5. action: "set_mode" ("auto" | "manual") */
    else if (strcmp(action, "set_mode") == 0) {
        char next_mode[16] = {0};
        json_parse_string(json_cmd, "mode", next_mode, sizeof(next_mode));
        irrigation_set_control_mode(next_mode);

        if (event_out) {
            if (strcmp(next_mode, "auto") == 0) {
                strncpy(event_out->type, "mode_auto", sizeof(event_out->type) - 1);
            } else {
                strncpy(event_out->type, "mode_manual", sizeof(event_out->type) - 1);
            }
            event_out->row = 0;
        }
        return true;
    }

    /* 6. action: "estop" */
    else if (strcmp(action, "estop") == 0) {
        irrigation_emergency_stop();
        if (event_out) {
            strncpy(event_out->type, "manual_stop", sizeof(event_out->type) - 1);
            event_out->row = 0;
            strncpy(event_out->reason, "Dung khan cap E-STOP", sizeof(event_out->reason) - 1);
            event_out->has_reason = true;
        }
        return true;
    }

    /* 7. action: "clear_fault" */
    else if (strcmp(action, "clear_fault") == 0) {
        irrigation_clear_fault();
        if (event_out) {
            strncpy(event_out->type, "fault_cleared", sizeof(event_out->type) - 1);
            event_out->row = 0;
        }
        return true;
    }

    /* 8. action: "sync_rtc" (Command from Backend / Web HMI) */
    else if (strcmp(action, "sync_rtc") == 0) {
        uint32_t epoch_val = 0;
        if (json_parse_uint32(json_cmd, "epoch", &epoch_val) && epoch_val > 1000000000) {
            irrigation_set_rtc_epoch(epoch_val);
        }
        char iso[64] = {0};
        if (json_parse_string(json_cmd, "iso", iso, sizeof(iso))) {
            irrigation_set_rtc_iso(iso);
        }

        if (event_out) {
            strncpy(event_out->type, "sync_rtc", sizeof(event_out->type) - 1);
            event_out->row = 0;
            strncpy(event_out->reason, "Dong bo gio tu backend", sizeof(event_out->reason) - 1);
            event_out->has_reason = true;
        }
        return true;
    }

    return false;
}

/* -------------------------------------------------------------------------- */
/* MQTT /config Handler (README_FIRMWARE_MQTT.md Section 6)                   */
/* -------------------------------------------------------------------------- */
bool irrigation_handle_config(const char *json_cfg)
{
    if (json_cfg == NULL) return false;

    ec600n_log("[IRRIGATION CFG] Applying new configuration parameters...\r\n");

    json_parse_uint8_array(json_cfg, "scheduleHour", s_config.scheduleHour, 2);
    json_parse_uint8_array(json_cfg, "scheduleMinute", s_config.scheduleMinute, 2);

    char row1Mode[16] = {0};
    if (json_parse_string(json_cfg, "row1Mode", row1Mode, sizeof(row1Mode))) {
        strncpy(s_config.row1Mode, row1Mode, sizeof(s_config.row1Mode) - 1);
    }

    int row1Dur = 0;
    if (json_parse_int(json_cfg, "row1DurationSec", &row1Dur)) {
        s_config.row1DurationSec = (uint16_t)row1Dur;
    }

    json_parse_float_array(json_cfg, "targetL", s_config.targetL, 3);

    float maxSec[3];
    uint8_t nMax = json_parse_float_array(json_cfg, "maxSeconds", maxSec, 3);
    for (uint8_t i = 0; i < nMax; i++) s_config.maxSeconds[i] = (uint16_t)maxSec[i];

    json_parse_float_array(json_cfg, "low", s_config.low, 2);
    json_parse_float_array(json_cfg, "high", s_config.high, 2);
    for (uint8_t i = 0; i < 2; i++) {
        if (s_config.low[i] > s_config.high[i]) {
            float tmp = s_config.low[i];
            s_config.low[i] = s_config.high[i];
            s_config.high[i] = tmp;
        }
    }

    float soak[2];
    uint8_t nSoak = json_parse_float_array(json_cfg, "soakSeconds", soak, 2);
    for (uint8_t i = 0; i < nSoak; i++) s_config.soakSeconds[i] = (uint16_t)soak[i];

    json_parse_float(json_cfg, "vpdHot", &s_config.vpdHot);
    json_parse_float(json_cfg, "vpdThresholdBoost", &s_config.vpdThresholdBoost);
    json_parse_float(json_cfg, "vpdVolumeBoost", &s_config.vpdVolumeBoost);

    json_parse_uint16_array(json_cfg, "soilDry", s_config.soilDry, 4);
    json_parse_uint16_array(json_cfg, "soilWet", s_config.soilWet, 4);

    float pulses[3];
    uint8_t nPulses = json_parse_float_array(json_cfg, "flowCalPulsesPerL", pulses, 3);
    for (uint8_t i = 0; i < nPulses; i++) s_config.flowCalPulsesPerL[i] = (uint16_t)pulses[i];

    int noFlow = 0;
    if (json_parse_int(json_cfg, "noFlowDelaySec", &noFlow)) {
        s_config.noFlowDelaySec = (uint16_t)noFlow;
    }

    ec600n_log("[IRRIGATION CFG] Config updated successfully (low=[%.1f,%.1f], high=[%.1f,%.1f], targetL=[%.1f,%.1f,%.1f])\r\n",
               s_config.low[0], s_config.low[1], s_config.high[0], s_config.high[1],
               s_config.targetL[0], s_config.targetL[1], s_config.targetL[2]);

    return true;
}

/* -------------------------------------------------------------------------- */
/* MQTT /data Telemetry Formatter (README_FIRMWARE_MQTT.md Section 4)          */
/* -------------------------------------------------------------------------- */
static void fmt_f1(char *out, size_t out_len, float v)
{
    if (v < 0.0f) v = 0.0f;
    int integer_part = (int)v;
    int decimal_part = (int)((v - (float)integer_part) * 10.0f + 0.5f);
    if (decimal_part >= 10) {
        integer_part++;
        decimal_part = 0;
    }
    snprintf(out, out_len, "%d.%d", integer_part, decimal_part);
}

static void fmt_f2(char *out, size_t out_len, float v)
{
    if (v < 0.0f) v = 0.0f;
    int integer_part = (int)v;
    int decimal_part = (int)((v - (float)integer_part) * 100.0f + 0.5f);
    if (decimal_part >= 100) {
        integer_part++;
        decimal_part = 0;
    }
    snprintf(out, out_len, "%d.%02d", integer_part, decimal_part);
}

uint16_t irrigation_build_telemetry_json(char *buf,
                                        uint16_t max_len,
                                        const float soil_pct[4],
                                        float temp_c,
                                        float rh_pct,
                                        int16_t rssi_dbm)
{
    if (buf == NULL || max_len == 0) return 0;

    s_system.seq++;
    s_system.rssi_dbm = rssi_dbm;

    char iso_time[40] = {0};
    char rtc_time[16] = {0};
    irrigation_get_iso_timestamp(iso_time, sizeof(iso_time));
    irrigation_get_rtc_time_str(rtc_time, sizeof(rtc_time));

    float vpd = irrigation_calc_vpd(temp_c, rh_pct);

    float s0 = soil_pct ? soil_pct[0] : 42.5f;
    float s1 = soil_pct ? soil_pct[1] : 44.0f;
    float s2 = soil_pct ? soil_pct[2] : 46.2f;
    float s3 = soil_pct ? soil_pct[3] : 48.1f;

    char str_s0[16], str_s1[16], str_s2[16], str_s3[16];
    char str_temp[16], str_rh[16], str_vpd[16];
    char str_d1[16], str_d2[16], str_d3[16];
    char str_f1[16], str_f2[16], str_f3[16];

    fmt_f1(str_s0, sizeof(str_s0), s0);
    fmt_f1(str_s1, sizeof(str_s1), s1);
    fmt_f1(str_s2, sizeof(str_s2), s2);
    fmt_f1(str_s3, sizeof(str_s3), s3);

    fmt_f1(str_temp, sizeof(str_temp), temp_c);
    fmt_f1(str_rh, sizeof(str_rh), rh_pct);
    fmt_f2(str_vpd, sizeof(str_vpd), vpd);

    fmt_f2(str_d1, sizeof(str_d1), s_system.rows[0].daily_l);
    fmt_f2(str_d2, sizeof(str_d2), s_system.rows[1].daily_l);
    fmt_f2(str_d3, sizeof(str_d3), s_system.rows[2].daily_l);

    fmt_f1(str_f1, sizeof(str_f1), s_system.rows[0].flow_lpm);
    fmt_f1(str_f2, sizeof(str_f2), s_system.rows[1].flow_lpm);
    fmt_f1(str_f3, sizeof(str_f3), s_system.rows[2].flow_lpm);

    int len = snprintf(buf, max_len,
        "{"
        "\"device_id\":\"%s\","
        "\"seq\":%lu,"
        "\"recorded_at\":\"%s\","
        "\"soil_pct\":[%s,%s,%s,%s],"
        "\"temp_c\":%s,"
        "\"rh_pct\":%s,"
        "\"vpd_kpa\":%s,"
        "\"tank_ok\":%s,"
        "\"pump_on\":%s,"
        "\"control_mode\":\"%s\","
        "\"rssi_dbm\":%d,"
        "\"rtc_time\":\"%s\","
        "\"rows\":["
        "{\"id\":1,\"valve\":%s,\"daily_l\":%s,\"flow_lpm\":%s,\"mode\":\"%s\"},"
        "{\"id\":2,\"valve\":%s,\"daily_l\":%s,\"flow_lpm\":%s,\"mode\":\"%s\"},"
        "{\"id\":3,\"valve\":%s,\"daily_l\":%s,\"flow_lpm\":%s,\"mode\":\"%s\"}"
        "]"
        "}",
        s_system.device_id,
        (unsigned long)s_system.seq,
        iso_time,
        str_s0, str_s1, str_s2, str_s3,
        str_temp,
        str_rh,
        str_vpd,
        s_system.tank_ok ? "true" : "false",
        s_system.pump ? "true" : "false",
        s_system.control_mode,
        rssi_dbm,
        rtc_time,
        s_system.rows[0].valve ? "true" : "false", str_d1, str_f1, row_mode_to_string(s_system.rows[0].mode),
        s_system.rows[1].valve ? "true" : "false", str_d2, str_f2, row_mode_to_string(s_system.rows[1].mode),
        s_system.rows[2].valve ? "true" : "false", str_d3, str_f3, row_mode_to_string(s_system.rows[2].mode)
    );

    return (len > 0 && len < max_len) ? (uint16_t)len : 0;
}

/* -------------------------------------------------------------------------- */
/* MQTT /events Formatter (README_FIRMWARE_MQTT.md Section 8)                  */
/* -------------------------------------------------------------------------- */
uint16_t irrigation_build_event_json(char *buf,
                                     uint16_t max_len,
                                     const irrigation_event_info_t *event)
{
    if (buf == NULL || max_len == 0 || event == NULL) return 0;

    char iso_time[40] = {0};
    irrigation_get_iso_timestamp(iso_time, sizeof(iso_time));

    int len = 0;
    char str_liters[16];
    if (event->has_liters) {
        fmt_f2(str_liters, sizeof(str_liters), event->liters);
    }

    if (event->has_reason) {
        if (event->has_liters) {
            len = snprintf(buf, max_len,
                "{\"device_id\":\"%s\",\"recorded_at\":\"%s\",\"row\":%u,\"type\":\"%s\",\"liters\":%s,\"detail\":{\"reason\":\"%s\"}}",
                s_system.device_id, iso_time, (unsigned int)event->row, event->type, str_liters, event->reason);
        } else {
            len = snprintf(buf, max_len,
                "{\"device_id\":\"%s\",\"recorded_at\":\"%s\",\"row\":%u,\"type\":\"%s\",\"liters\":null,\"detail\":{\"reason\":\"%s\"}}",
                s_system.device_id, iso_time, (unsigned int)event->row, event->type, event->reason);
        }
    } else {
        if (event->has_liters) {
            len = snprintf(buf, max_len,
                "{\"device_id\":\"%s\",\"recorded_at\":\"%s\",\"row\":%u,\"type\":\"%s\",\"liters\":%s}",
                s_system.device_id, iso_time, (unsigned int)event->row, event->type, str_liters);
        } else {
            len = snprintf(buf, max_len,
                "{\"device_id\":\"%s\",\"recorded_at\":\"%s\",\"row\":%u,\"type\":\"%s\",\"liters\":null}",
                s_system.device_id, iso_time, (unsigned int)event->row, event->type);
        }
    }

    return (len > 0 && len < max_len) ? (uint16_t)len : 0;
}

/* -------------------------------------------------------------------------- */
/* Legacy Compatibility: REST API Payload Processor                            */
/* -------------------------------------------------------------------------- */
irrigation_status_t irrigation_process_rest_payload(const char *payload,
                                                    char *json_resp_out,
                                                    uint16_t max_resp_len)
{
    if (payload == NULL) return IRRIGATION_ERR_PARAM;

    /* Check if this is an MQTT command format {"action":...} */
    if (strstr(payload, "\"action\"") != NULL) {
        irrigation_event_info_t ev;
        if (irrigation_handle_command(payload, &ev)) {
            if (json_resp_out && max_resp_len > 0) {
                snprintf(json_resp_out, max_resp_len, "{\"status\":\"ok\",\"action_executed\":true}");
            }
            return IRRIGATION_OK;
        }
    }

    /* Fallback: Direct pump / valve state format */
    irrigation_state_t target;
    irrigation_get_state(&target);

    int pump_v = -1, v1_v = -1, v2_v = -1, v3_v = -1;
    if (json_parse_int(payload, "pump", &pump_v)) target.pump = (pump_v != 0);
    if (json_parse_int(payload, "valve1", &v1_v)) target.valve1 = (v1_v != 0);
    if (json_parse_int(payload, "valve2", &v2_v)) target.valve2 = (v2_v != 0);
    if (json_parse_int(payload, "valve3", &v3_v)) target.valve3 = (v3_v != 0);

    irrigation_state_t actual;
    irrigation_status_t st = irrigation_apply_state(&target, &actual);

    if (json_resp_out && max_resp_len > 0) {
        uint8_t open_count = irrigation_get_open_valves_count(actual.valve1, actual.valve2, actual.valve3);
        if (st == IRRIGATION_WARN_INTERLOCK_TRIPPED) {
            snprintf(json_resp_out, max_resp_len,
                     "{\"status\":\"warning\",\"error\":\"Safety Interlock: Pump denied because 0 valves are open\","
                     "\"pump\":%d,\"valve1\":%d,\"valve2\":%d,\"valve3\":%d,\"open_valves\":%d}",
                     actual.pump ? 1 : 0, actual.valve1 ? 1 : 0, actual.valve2 ? 1 : 0, actual.valve3 ? 1 : 0,
                     open_count);
        } else {
            snprintf(json_resp_out, max_resp_len,
                     "{\"status\":\"ok\",\"pump\":%d,\"valve1\":%d,\"valve2\":%d,\"valve3\":%d,\"open_valves\":%d}",
                     actual.pump ? 1 : 0, actual.valve1 ? 1 : 0, actual.valve2 ? 1 : 0, actual.valve3 ? 1 : 0,
                     open_count);
        }
    }
    return st;
}

irrigation_status_t irrigation_poll_backend_api(ec600n_device_t *dev,
                                                const char *backend_url,
                                                char *resp_buf,
                                                uint16_t resp_max_len)
{
    if (dev == NULL || backend_url == NULL) return IRRIGATION_ERR_PARAM;

    char http_resp[512] = {0};
    char *buf = resp_buf ? resp_buf : http_resp;
    uint16_t max_len = resp_buf ? resp_max_len : sizeof(http_resp);

    ec600n_log("[IRRIGATION] Polling backend: %s\r\n", backend_url);
    if (ec600n_http_get(dev, backend_url, buf, max_len, 10000) != EC600N_OK) {
        return IRRIGATION_ERR_HTTP;
    }
    return irrigation_process_rest_payload(buf, NULL, 0);
}

irrigation_status_t irrigation_report_status_to_backend(ec600n_device_t *dev,
                                                        const char *backend_url,
                                                        const char *device_id)
{
    if (dev == NULL || backend_url == NULL) return IRRIGATION_ERR_PARAM;

    char json_body[256];
    char http_resp[128];

    snprintf(json_body, sizeof(json_body),
             "{\"device_id\":\"%s\",\"pump\":%d,\"valve1\":%d,\"valve2\":%d,\"valve3\":%d}",
             device_id ? device_id : s_system.device_id,
             s_system.pump ? 1 : 0,
             s_system.rows[0].valve ? 1 : 0,
             s_system.rows[1].valve ? 1 : 0,
             s_system.rows[2].valve ? 1 : 0);

    return (ec600n_http_post(dev, backend_url, "application/json", json_body,
                             http_resp, sizeof(http_resp), 10000) == EC600N_OK)
           ? IRRIGATION_OK : IRRIGATION_ERR_HTTP;
}
