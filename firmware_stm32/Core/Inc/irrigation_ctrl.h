/**
  ******************************************************************************
  * @file    irrigation_ctrl.h
  * @brief   Irrigation Actuator Controller and Backend MQTT Integration for STM32.
  *          Target: STM32F401CCU6 BlackPill + Quectel EC600N 4G Cat 1 Modem.
  *          Adheres strictly to README_FIRMWARE_MQTT.md and TESTED_EC600N_DEBUG.md.
  *
  *          Hardware Pin Mapping:
  *            - PB4: Motor Water Pump Relay (HIGH = ON)
  *            - PB5: Solenoid Valve 1 / Row A Relay (HIGH = OPEN)
  *            - PB8: Solenoid Valve 2 / Row B Relay (HIGH = OPEN)
  *            - PB9: Solenoid Valve 3 / Row C Relay (HIGH = OPEN)
  *            - PA0: ADC1_IN0 (Soil Moisture B-1)
  *            - PA1: ADC1_IN1 (Soil Moisture B-3)
  *            - PA2: ADC1_IN2 (Soil Moisture C-1)
  *            - PA3: ADC1_IN3 (Soil Moisture C-3)
  *            - PC13: LED Heartbeat
  *
  *          Safety Interlock Rules:
  *            1. Water pump PB4 is ONLY permitted to run when at least 1 valve is open.
  *            2. Water pump PB4 is denied if tank is empty (tank_ok == false).
  *            3. If all open valves are closed while pump is running, pump stops automatically.
  *            4. Hydraulic sequencing: open valves BEFORE starting pump; stop pump BEFORE closing valves.
  ******************************************************************************
  */

#ifndef __IRRIGATION_CTRL_H__
#define __IRRIGATION_CTRL_H__

#ifdef __cplusplus
extern "C" {
#endif

#include "main.h"
#include "ec600n.h"
#include <stdbool.h>
#include <stdint.h>
#include <stddef.h>

#define IRRIGATION_ROW_COUNT            3
#define IRRIGATION_SOIL_SENSOR_COUNT    4
#define IRRIGATION_MAX_SCHEDULES        24

/* Row Operating Mode (README_FIRMWARE_MQTT.md Section 4) */
typedef enum {
    ROW_MODE_IDLE = 0,          /* "idle" */
    ROW_MODE_MANUAL,            /* "manual" */
    ROW_MODE_AUTO,              /* "auto" */
    ROW_MODE_SOAKING,           /* "soaking" */
    ROW_MODE_FAULT_LOCKED       /* "fault_locked" */
} irrigation_row_mode_t;

/* Status and error codes */
typedef enum {
    IRRIGATION_OK                     =  0,
    IRRIGATION_WARN_INTERLOCK_TRIPPED =  1, /* Pump denied/stopped: 0 valves open or tank empty */
    IRRIGATION_ERR_PARAM              = -1,
    IRRIGATION_ERR_PARSE              = -2,
    IRRIGATION_ERR_HTTP               = -3
} irrigation_status_t;

/* State for each row (A=1, B=2, C=3) */
typedef struct {
    uint8_t               id;        /* 1 = Row A, 2 = Row B, 3 = Row C */
    bool                  valve;     /* Output state: true = OPEN, false = CLOSED */
    float                 daily_l;   /* Cumulative liters for this row today */
    float                 flow_lpm;  /* Flow rate in L/min */
    irrigation_row_mode_t mode;      /* idle, manual, auto, soaking, fault_locked */
} irrigation_row_state_t;

/* Global system state */
typedef struct {
    char                   device_id[32];   /* e.g. "stm32_hvnn_test_01" */
    uint32_t               seq;             /* Sequence counter incremented per telemetry packet */
    bool                   pump;            /* PB4 state: true = ON, false = OFF */
    bool                   tank_ok;         /* true = water sufficient, false = tank empty */
    char                   control_mode[10];/* "manual" or "auto" */
    int16_t                rssi_dbm;        /* Cellular signal in dBm */
    irrigation_row_state_t rows[IRRIGATION_ROW_COUNT];
} irrigation_system_state_t;

/* Configuration parameters from /config (README_FIRMWARE_MQTT.md Section 6) */
typedef struct {
    uint8_t  scheduleCount;          /* 1..24; derived from the received arrays */
    uint8_t  scheduleHour[IRRIGATION_MAX_SCHEDULES];
    uint8_t  scheduleMinute[IRRIGATION_MAX_SCHEDULES];
    char     row1Mode[16];           /* "volume" or "duration" */
    uint16_t row1DurationSec;        /* e.g. 45 seconds */
    float    targetL[3];             /* [A, B, C] Target liters per cycle (e.g. [2.0, 2.0, 2.0]) */
    uint16_t maxSeconds[3];          /* [A, B, C] Max valve open time (e.g. [900, 900, 900]) */
    float    low[2];                 /* [B, C] Moisture lower threshold % (e.g. [35.0, 38.0]) */
    float    high[2];                /* [B, C] Moisture upper threshold % (e.g. [55.0, 58.0]) */
    uint16_t soakSeconds[2];         /* [B, C] Soak interval seconds (e.g. [1800, 1800]) */
    float    vpdHot;                 /* VPD hot threshold in kPa (e.g. 1.5) */
    float    vpdThresholdBoost;      /* Soil moisture threshold boost % (e.g. 8.0) */
    float    vpdVolumeBoost;         /* Volume boost multiplier (e.g. 0.35) */
    uint16_t soilDry[4];             /* Calibration dry raw ADC [B-1, B-3, C-1, C-3] (e.g. 3100) */
    uint16_t soilWet[4];             /* Calibration wet raw ADC [B-1, B-3, C-1, C-3] (e.g. 1250) */
    bool     floatLowLevel;          /* true: LOW level on float sensor = tank empty */
    uint16_t flowCalPulsesPerL[3];   /* Flow meter pulses per liter [A, B, C] (e.g. 450) */
    float    manualFlowLpm[3];       /* Manual estimated flow rate in L/min [A, B, C] (e.g. [1.8, 1.8, 1.8]) */
    uint16_t noFlowDelaySec;         /* Delay before no-flow alarm in seconds (e.g. 5) */
} irrigation_config_t;

/* Backward Compatibility Actuator State structure */
typedef struct {
    bool pump;      /* PB4: Motor water pump */
    bool valve1;    /* PB5: Valve 1 / Row A */
    bool valve2;    /* PB8: Valve 2 / Row B */
    bool valve3;    /* PB9: Valve 3 / Row C */
} irrigation_state_t;

/* Event Information structure for /events */
typedef struct {
    char    type[32];       /* Event type string */
    uint8_t row;            /* 1=A, 2=B, 3=C, 0=system */
    float   liters;         /* Liters or negative if none */
    bool    has_liters;     /* Whether liters is present */
    char    reason[96];     /* Reason string for detail.reason */
    bool    has_reason;     /* Whether detail.reason is present */
} irrigation_event_info_t;

/* -------------------------------------------------------------------------- */
/* Controller Lifecycle & Hardware Functions                                  */
/* -------------------------------------------------------------------------- */
typedef void (*irrigation_event_cb_t)(const irrigation_event_info_t *event);
void irrigation_set_event_callback(irrigation_event_cb_t cb);
void irrigation_init(void);
void irrigation_emergency_stop(void);
void irrigation_get_state(irrigation_state_t *state);
void irrigation_get_system_state(irrigation_system_state_t *state);
const irrigation_config_t* irrigation_get_config(void);
bool irrigation_is_pump_allowed(bool v1, bool v2, bool v3);
uint8_t irrigation_get_open_valves_count(bool v1, bool v2, bool v3);

/* -------------------------------------------------------------------------- */
/* Hardware Control Helpers                                                   */
/* -------------------------------------------------------------------------- */
irrigation_status_t irrigation_set_state(bool pump, bool v1, bool v2, bool v3);
irrigation_status_t irrigation_apply_state(const irrigation_state_t *target, irrigation_state_t *actual);
bool                irrigation_set_row_valve(uint8_t row, bool open);
bool                irrigation_set_pump(bool on);
void                irrigation_set_control_mode(const char *mode);
void                irrigation_set_tank_ok(bool ok);
void                irrigation_clear_fault(void);

/* -------------------------------------------------------------------------- */
/* Science, Physics & Calibration Helpers                                     */
/* -------------------------------------------------------------------------- */
float irrigation_calc_vpd(float temp_c, float rh_pct);
float irrigation_calc_soil_pct(uint8_t sensor_idx, uint16_t adc_raw);
void  irrigation_step_physics(uint32_t delta_ms, const float soil_pct[4], float temp_c, float rh_pct);

/* -------------------------------------------------------------------------- */
/* Time & RTC Clock Synchronization                                           */
/* -------------------------------------------------------------------------- */
void irrigation_set_rtc_epoch(uint32_t epoch);
void irrigation_set_rtc_iso(const char *iso_str);
void irrigation_sync_time_from_ec600n(const ec600n_time_t *time);
void irrigation_get_iso_timestamp(char *buf, size_t max_len);
void irrigation_get_rtc_time_str(char *buf, size_t max_len);

/* -------------------------------------------------------------------------- */
/* MQTT / REST Payload Processors                                             */
/* -------------------------------------------------------------------------- */
/* Handles commands from /command */
bool irrigation_handle_command(const char *json_cmd, irrigation_event_info_t *event_out);

/* Handles configuration updates from /config */
bool irrigation_handle_config(const char *json_cfg);

/* Formats JSON telemetry packet for /data (README_FIRMWARE_MQTT.md Section 4) */
uint16_t irrigation_build_telemetry_json(char *buf,
                                        uint16_t max_len,
                                        const float soil_pct[4],
                                        float temp_c,
                                        float rh_pct,
                                        int16_t rssi_dbm);

/* Formats JSON event packet for /events (README_FIRMWARE_MQTT.md Section 8) */
uint16_t irrigation_build_event_json(char *buf,
                                     uint16_t max_len,
                                     const irrigation_event_info_t *event);

/* Legacy REST API string processor */
irrigation_status_t irrigation_process_rest_payload(const char *payload,
                                                    char *json_resp_out,
                                                    uint16_t max_resp_len);

/* Legacy REST API backend polling helpers */
irrigation_status_t irrigation_poll_backend_api(ec600n_device_t *dev,
                                                const char *backend_url,
                                                char *resp_buf,
                                                uint16_t resp_max_len);

irrigation_status_t irrigation_report_status_to_backend(ec600n_device_t *dev,
                                                        const char *backend_url,
                                                        const char *device_id);

#ifdef __cplusplus
}
#endif

#endif /* __IRRIGATION_CTRL_H__ */
