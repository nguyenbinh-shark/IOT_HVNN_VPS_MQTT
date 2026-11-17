#pragma once

// ---- WiFi ----------------------------------------------------------------
// Leave WIFI_SSID empty ("") to boot directly into the ESP32 self-hosted AP.
// Otherwise, if STA connection fails within STA_TIMEOUT_MS it falls back to AP.
#define WIFI_SSID       "ESP32"
#define WIFI_PASSWORD   "1"
#define STA_TIMEOUT_MS  15000

// ---- Access point fallback ----------------------------------------------
#define AP_SSID         "ESP32-STM32-OTA"
#define AP_PASSWORD     "stm32ota123"   // >= 8 chars; "" for an open AP

// ---- mDNS ----------------------------------------------------------------
#define MDNS_HOSTNAME   "stm32ota"      // http://stm32ota.local

// ---- Storage -------------------------------------------------------------
#define UPLOAD_PATH     "/firmware.bin"

// ---- SWD pins (see TODO.md wiring table) --------------------------------
#define SWD_PIN_SWDIO   18
#define SWD_PIN_SWCLK   19

// ---- Optional HTTP Basic Auth -------------------------------------------
// Define OTA_BASIC_AUTH_USER/PASS via build_flags to protect every route.
// Leave undefined for an open (trusted-LAN) setup.
//   build_flags = -DOTA_BASIC_AUTH_USER='"admin"' -DOTA_BASIC_AUTH_PASS='"secret"'
