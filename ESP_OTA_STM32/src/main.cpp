// ESP32-WROOM-32D -> STM32F401RCT6 remote SWD programmer.
//
//  * WiFi STA only (no AP, no web server, no web UI)
//  * MQTTS commands (topics in mqtt.md / config.h)
//  * .bin download over HTTP/HTTPS into LittleFS
//  * SWD flashing in a dedicated FreeRTOS worker task fed by a queue
//  * LED D2 (GPIO2) shows WiFi / MQTT state

#include <Arduino.h>
#include <HTTPClient.h>
#include <LittleFS.h>
#include <PubSubClient.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>

#include "config.h"
#include "stm32_flash.h"
#include "swd.h"

// ---------------------------------------------------------------------------
// Shared state

static volatile bool     g_wifiUp = false;
static volatile bool     g_mqttUp = false;
static volatile uint32_t g_wifiPulseUntil = 0;
static volatile bool     g_busy = false;          // a flash/reset/check job is queued or running
static volatile bool     g_stm32LinkUp = false;
static volatile uint32_t g_stm32DpId = 0;

enum JobType : uint8_t { JOB_FLASH, JOB_RESET_STM32, JOB_CHECK_STM32 };
struct Job {
  JobType type;
  char    url[512];
};

static QueueHandle_t g_jobQueue;
static QueueHandle_t g_statusQueue;
#define STATUS_LEN 192

static WiFiClientSecure g_mqttNet;
static PubSubClient     g_mqtt(g_mqttNet);

static uint32_t g_lastWifiAttempt = 0;
static uint32_t g_mqttBackoff = MQTT_BACKOFF_MIN_MS;
static uint32_t g_mqttNextAttempt = 0;
static uint32_t g_ecResetUntil = 0;
static uint32_t g_restartAt = 0;

// ---------------------------------------------------------------------------
// Status: Serial log + queued for MQTT publish (published from loop()).

static void statusf(const char* fmt, ...) {
  char buf[STATUS_LEN];
  va_list ap;
  va_start(ap, fmt);
  vsnprintf(buf, sizeof(buf), fmt, ap);
  va_end(ap);
  Serial.printf("[STATUS] %s\n", buf);
  if (g_statusQueue) xQueueSend(g_statusQueue, buf, 0);
}

static void publishPendingStatus() {
  if (!g_mqtt.connected()) return;
  char buf[STATUS_LEN];
  while (xQueueReceive(g_statusQueue, buf, 0) == pdTRUE) {
    g_mqtt.publish(TOPIC_STATUS, buf);
    if (!g_mqtt.connected()) break;
  }
}

// ---------------------------------------------------------------------------
// LED D2 controller (own task, non-blocking for the rest of the system)
//   WiFi down                 -> OFF
//   WiFi just connected       -> solid ON for LED_WIFI_PULSE_MS, then short OFF gap
//   WiFi OK, MQTT down        -> solid ON
//   WiFi OK, MQTT connected   -> slow blink

static void ledTask(void*) {
  for (;;) {
    const uint32_t now = millis();
    const int32_t toPulseEnd = (int32_t)(g_wifiPulseUntil - now);
    bool on;
    if (!g_wifiUp)                       on = false;
    else if (toPulseEnd > 0)             on = true;
    else if (toPulseEnd > -LED_GAP_MS)   on = false;
    else if (!g_mqttUp)                  on = true;
    else                                 on = (now / LED_SLOW_BLINK_MS) & 1;
    digitalWrite(LED_PIN, on ? LED_ON_LEVEL : !LED_ON_LEVEL);
    vTaskDelay(pdMS_TO_TICKS(20));
  }
}

// ---------------------------------------------------------------------------
// HTTP/HTTPS download into LittleFS

// Stream adapter that writes into a File and refuses to grow past a limit,
// so HTTPClient::writeToStream() aborts on oversize (chunked or not).
class LimitedFileStream : public Stream {
 public:
  LimitedFileStream(File& f, size_t limit) : _f(f), _limit(limit) {}
  size_t write(uint8_t b) override { return write(&b, 1); }
  size_t write(const uint8_t* buf, size_t len) override {
    if (_written + len > _limit) { overflow = true; return 0; }
    size_t n = _f.write(buf, len);
    _written += n;
    return n;
  }
  int available() override { return 0; }
  int read() override { return -1; }
  int peek() override { return -1; }
  void flush() override { _f.flush(); }
  size_t written() const { return _written; }
  bool overflow = false;

 private:
  File&  _f;
  size_t _limit;
  size_t _written = 0;
};

static bool downloadFirmware(const char* url, uint32_t* outSize, char* err, size_t errLen) {
  const bool https = strncmp(url, "https://", 8) == 0;
  if (!https && strncmp(url, "http://", 7) != 0) {
    snprintf(err, errLen, "Invalid URL (need http:// or https://): %s", url);
    return false;
  }

  WiFiClient plain;
  WiFiClientSecure secure;
  if (https) {
#if HTTPS_DOWNLOAD_INSECURE
    secure.setInsecure();
#else
    secure.setCACert(MQTT_ROOT_CA);
#endif
  }

  HTTPClient http;
  http.setReuse(false);
  http.setConnectTimeout(HTTP_TIMEOUT_MS);
  http.setTimeout(HTTP_TIMEOUT_MS);
  http.setFollowRedirects(HTTPC_STRICT_FOLLOW_REDIRECTS);
  if (!http.begin(https ? (WiFiClient&)secure : plain, url)) {
    snprintf(err, errLen, "HTTP begin failed for %s", url);
    return false;
  }

  Serial.printf("[HTTP] GET %s ...\n", url);
  int code = http.GET();
  if (code != HTTP_CODE_OK) {
    snprintf(err, errLen, "HTTP GET failed: %d %s", code,
             code < 0 ? HTTPClient::errorToString(code).c_str() : "");
    http.end();
    return false;
  }

  int len = http.getSize();   // -1 when chunked / unknown
  if (len == 0) {
    snprintf(err, errLen, "HTTP payload is empty");
    http.end();
    return false;
  }
  if (len > (int)STM32_FLASH_SIZE) {
    snprintf(err, errLen, "Firmware too large: %d B > %lu B", len, (unsigned long)STM32_FLASH_SIZE);
    http.end();
    return false;
  }

  LittleFS.remove(FIRMWARE_PATH);
  size_t freeBytes = LittleFS.totalBytes() - LittleFS.usedBytes();
  if (len > 0 && (size_t)len + 4096 > freeBytes) {
    snprintf(err, errLen, "Not enough LittleFS space (%u free)", (unsigned)freeBytes);
    http.end();
    return false;
  }

  File f = LittleFS.open(FIRMWARE_PATH, "w");
  if (!f) {
    snprintf(err, errLen, "Cannot create %s", FIRMWARE_PATH);
    http.end();
    return false;
  }

  LimitedFileStream out(f, STM32_FLASH_SIZE);
  int got = http.writeToStream(&out);
  f.close();
  http.end();

  bool ok = false;
  if (out.overflow)                     snprintf(err, errLen, "Firmware exceeds %lu B", (unsigned long)STM32_FLASH_SIZE);
  else if (got < 0)                     snprintf(err, errLen, "HTTP download error: %s", HTTPClient::errorToString(got).c_str());
  else if (got == 0)                    snprintf(err, errLen, "HTTP payload is empty");
  else if (len > 0 && got != len)       snprintf(err, errLen, "Download incomplete: %d/%d B", got, len);
  else                                  ok = true;

  if (!ok) {
    LittleFS.remove(FIRMWARE_PATH);
    return false;
  }
  *outSize = (uint32_t)got;
  return true;
}

// ---------------------------------------------------------------------------
// Worker task: download + SWD flash / SWD reset. Never runs in MQTT callback.

static void flashProgress(const char* stage, uint32_t done, uint32_t total) {
  static const char* lastStage = nullptr;
  static int lastPct = -1;
  int pct = total ? (int)((uint64_t)done * 100 / total) : 100;
  if (stage != lastStage) { lastStage = stage; lastPct = -1; }
  if (pct / 25 != lastPct / 25 || pct == 100) {
    if (pct != lastPct) statusf("flash: %s %d%%", stage, pct);
    lastPct = pct;
  }
}

static void reportStm32Probe() {
  static char err[STATUS_LEN - 32];
  Stm32Info info;
  if (stm32Probe(&info, err, sizeof(err))) {
    g_stm32LinkUp = true;
    g_stm32DpId = info.dpIdcode;
    statusf("stm32: CONNECTED DP=0x%08lX DEV_ID=0x%03X REV=0x%04X Flash=%luKB RDP=0x%02X",
            (unsigned long)info.dpIdcode, info.devId, info.revId,
            (unsigned long)info.flashSizeKB, info.rdpLevel);
  } else {
    g_stm32LinkUp = (info.dpIdcode != 0);
    g_stm32DpId = info.dpIdcode;
    statusf("stm32: DISCONNECTED - %s", err);
  }
}

static void workerTask(void*) {
  static Job job;
  static char err[STATUS_LEN - 32];
  bool linkCheckedOnce = false;

  for (;;) {
    if (xQueueReceive(g_jobQueue, &job, pdMS_TO_TICKS(3000)) != pdTRUE) {
      uint32_t dpId = 0;
      bool up = stm32CheckLink(&dpId);
      if (!linkCheckedOnce || up != g_stm32LinkUp || dpId != g_stm32DpId) {
        linkCheckedOnce = true;
        g_stm32LinkUp = up;
        g_stm32DpId = dpId;
        if (up) statusf("stm32: CONNECTED DP=0x%08lX", (unsigned long)dpId);
        else    statusf("stm32: DISCONNECTED (no SWD ACK)");
      }
      continue;
    }
    err[0] = 0;

    if (job.type == JOB_FLASH) {
      uint32_t t0 = millis();
      uint32_t size = 0;
      statusf("flash: downloading %s", job.url);
      if (!downloadFirmware(job.url, &size, err, sizeof(err))) {
        statusf("flash: FAILED download - %s", err);
      } else {
        statusf("flash: downloaded %lu B, flashing STM32 over SWD", (unsigned long)size);
        if (stm32FlashFile(FIRMWARE_PATH, flashProgress, err, sizeof(err))) {
          g_stm32LinkUp = true;
          statusf("flash: OK %lu B in %lu ms, STM32 running", (unsigned long)size,
                  (unsigned long)(millis() - t0));
        } else {
          statusf("flash: FAILED - %s", err);
        }
      }
    } else if (job.type == JOB_RESET_STM32) {
      if (stm32Reset(err, sizeof(err))) statusf("reset stm32: OK");
      else                              statusf("reset stm32: FAILED - %s", err);
    } else if (job.type == JOB_CHECK_STM32) {
      reportStm32Probe();
      linkCheckedOnce = true;
    }

    g_busy = false;
  }
}

static bool queueJob(JobType type, const char* url) {
  if (g_busy) {
    statusf("busy: a flash/reset job is already running, command ignored");
    return false;
  }
  static Job job;
  job.type = type;
  strlcpy(job.url, url ? url : "", sizeof(job.url));
  g_busy = true;
  if (xQueueSend(g_jobQueue, &job, 0) != pdTRUE) {
    g_busy = false;
    statusf("job queue full, command ignored");
    return false;
  }
  return true;
}

// ---------------------------------------------------------------------------
// MQTT

// Accepts: plain URL, JSON {"url":"..."}, or empty/other text (default URL).
static String extractUrl(const String& payload) {
  String p = payload;
  p.trim();
  if (p.startsWith("{")) {
    int k = p.indexOf("\"url\"");
    if (k >= 0) {
      int colon = p.indexOf(':', k + 5);
      int q1 = colon >= 0 ? p.indexOf('"', colon + 1) : -1;
      int q2 = q1 >= 0 ? p.indexOf('"', q1 + 1) : -1;
      if (q1 >= 0 && q2 > q1) return p.substring(q1 + 1, q2);
    }
    return String(FIRMWARE_DEFAULT_URL);
  }
  if (p.startsWith("http://") || p.startsWith("https://")) return p;
  return String(FIRMWARE_DEFAULT_URL);
}

static void onMqttMessage(char* topic, byte* payload, unsigned int length) {
  String msg;
  msg.reserve(length);
  for (unsigned int i = 0; i < length; i++) msg += (char)payload[i];
  Serial.printf("[MQTT] <- %s : %s\n", topic, msg.c_str());

  if (strcmp(topic, TOPIC_FLASH_STM32) == 0) {
    String url = extractUrl(msg);
    if (url.length() == 0) {
      statusf("flash: no .bin URL in payload and FIRMWARE_DEFAULT_URL is empty");
      return;
    }
    queueJob(JOB_FLASH, url.c_str());
  } else if (strcmp(topic, TOPIC_RESET_STM32) == 0) {
    queueJob(JOB_RESET_STM32, nullptr);
  } else if (strcmp(topic, TOPIC_CHECK_STM32) == 0) {
    queueJob(JOB_CHECK_STM32, nullptr);
  } else if (strcmp(topic, TOPIC_RESET_EC600N) == 0) {
#if EC600N_RST_PIN >= 0
    digitalWrite(EC600N_RST_PIN, EC600N_RST_ACTIVE_LEVEL);
    g_ecResetUntil = millis() + EC600N_RST_PULSE_MS;
    if (g_ecResetUntil == 0) g_ecResetUntil = 1;
    statusf("reset ec600n: pulse %d ms", EC600N_RST_PULSE_MS);
#else
    statusf("reset ec600n: EC600N_RST_PIN not configured");
#endif
  } else if (strcmp(topic, TOPIC_RESET_ESP32) == 0) {
    if (g_busy) {
      statusf("reset esp32: refused, flash job in progress");
      return;
    }
    statusf("reset esp32: restarting");
    g_restartAt = millis() + 500;
    if (g_restartAt == 0) g_restartAt = 1;
  }
}

static bool mqttConnect() {
  Serial.printf("[MQTT] connecting to %s:%d as %s ...\n", ESP32_MQTT_BROKER_HOST,
                ESP32_MQTT_BROKER_PORT, ESP32_MQTT_CLIENT_ID);
  if (!g_mqtt.connect(ESP32_MQTT_CLIENT_ID, ESP32_MQTT_USERNAME, EC600N_MQTT_PASSWORD)) {
    char tlsErr[100] = {0};
    g_mqttNet.lastError(tlsErr, sizeof(tlsErr));
    Serial.printf("[MQTT] connect failed, state=%d (%s), TLS: %s\n", g_mqtt.state(),
                  g_mqtt.state() == MQTT_CONNECT_BAD_CREDENTIALS ? "bad credentials" :
                  g_mqtt.state() == MQTT_CONNECT_UNAUTHORIZED   ? "unauthorized" :
                  g_mqtt.state() == MQTT_CONNECTION_TIMEOUT     ? "timeout / TLS" :
                  g_mqtt.state() == MQTT_CONNECT_FAILED         ? "network / TLS" : "other",
                  tlsErr[0] ? tlsErr : "-");
    return false;
  }
  const char* topics[] = {
    TOPIC_FLASH_STM32, TOPIC_RESET_STM32, TOPIC_CHECK_STM32,
    TOPIC_RESET_EC600N, TOPIC_RESET_ESP32
  };
  for (const char* t : topics) {
    bool ok = g_mqtt.subscribe(t, 1);
    Serial.printf("[MQTT] subscribe %s %s\n", t, ok ? "OK" : "FAILED");
  }
  if (g_stm32LinkUp) {
    statusf("online %s ip=%s stm32=CONNECTED(0x%08lX)", ESP32_DEVICE_ID,
            WiFi.localIP().toString().c_str(), (unsigned long)g_stm32DpId);
  } else {
    statusf("online %s ip=%s stm32=DISCONNECTED", ESP32_DEVICE_ID,
            WiFi.localIP().toString().c_str());
  }
  return true;
}

static void serviceMqtt(uint32_t now) {
  if (g_mqtt.connected()) {
    g_mqtt.loop();
    return;
  }
  if (g_mqttUp) {
    g_mqttUp = false;
    Serial.printf("[MQTT] disconnected (state=%d)\n", g_mqtt.state());
    g_mqttNextAttempt = now + g_mqttBackoff;
    return;
  }
  if ((int32_t)(now - g_mqttNextAttempt) < 0) return;

  if (mqttConnect()) {
    g_mqttUp = true;
    g_mqttBackoff = MQTT_BACKOFF_MIN_MS;
  } else {
    g_mqttNextAttempt = millis() + g_mqttBackoff;
    Serial.printf("[MQTT] retry in %lu ms\n", (unsigned long)g_mqttBackoff);
    g_mqttBackoff = min<uint32_t>(g_mqttBackoff * 2, MQTT_BACKOFF_MAX_MS);
  }
}

// ---------------------------------------------------------------------------
// WiFi STA

static void wifiBegin() {
  Serial.printf("[WiFi] connecting to \"%s\" ...\n", WIFI_SSID);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  g_lastWifiAttempt = millis();
}

static void serviceWifi(uint32_t now) {
  const bool up = WiFi.status() == WL_CONNECTED;
  if (up && !g_wifiUp) {
    Serial.printf("[WiFi] connected, IP %s RSSI %d dBm\n",
                  WiFi.localIP().toString().c_str(), WiFi.RSSI());
    g_wifiPulseUntil = now + LED_WIFI_PULSE_MS;
    g_wifiUp = true;
    g_mqttBackoff = MQTT_BACKOFF_MIN_MS;
    g_mqttNextAttempt = now;
  } else if (!up && g_wifiUp) {
    Serial.println("[WiFi] connection lost");
    g_wifiUp = false;
    g_mqttUp = false;
    g_mqtt.disconnect();
    g_lastWifiAttempt = now;
  }
  if (!up && now - g_lastWifiAttempt > WIFI_RETRY_INTERVAL_MS) {
    WiFi.disconnect();
    wifiBegin();
  }
}

// ---------------------------------------------------------------------------
// Serial debug commands (optional, via USB monitor 115200)

static void serviceSerial() {
  static char line[64];
  static size_t pos = 0;
  while (Serial.available()) {
    char c = (char)Serial.read();
    if (c == '\r') continue;
    if (c != '\n') {
      if (pos + 1 < sizeof(line)) line[pos++] = c;
      continue;
    }
    line[pos] = 0;
    pos = 0;
    String cmd(line);
    cmd.trim();
    cmd.toLowerCase();
    if (cmd.length() == 0) continue;

    if (cmd == "check" || cmd == "c") {
      queueJob(JOB_CHECK_STM32, nullptr);
    } else if (cmd == "reset") {
      queueJob(JOB_RESET_STM32, nullptr);
    } else if (cmd == "status" || cmd == "s") {
      Serial.printf("[INFO] WiFi=%s IP=%s MQTT=%s STM32=%s DP=0x%08lX busy=%d\n",
                    g_wifiUp ? "UP" : "DOWN",
                    g_wifiUp ? WiFi.localIP().toString().c_str() : "-",
                    g_mqttUp ? "UP" : "DOWN",
                    g_stm32LinkUp ? "CONNECTED" : "DISCONNECTED",
                    (unsigned long)g_stm32DpId, (int)g_busy);
    } else {
      Serial.println("[HELP] commands: check (probe STM32), status, reset");
    }
  }
}

// ---------------------------------------------------------------------------

void setup() {
  pinMode(LED_PIN, OUTPUT);
  digitalWrite(LED_PIN, !LED_ON_LEVEL);       // LED D2 off at boot

  Serial.begin(115200);
  delay(100);
  Serial.println();
  Serial.println("=== ESP32 -> STM32F401 remote SWD programmer (MQTTS + HTTP) ===");

#if EC600N_RST_PIN >= 0
  pinMode(EC600N_RST_PIN, OUTPUT);
  digitalWrite(EC600N_RST_PIN, !EC600N_RST_ACTIVE_LEVEL);
#endif
#if STM32_NRST_PIN >= 0
  pinMode(STM32_NRST_PIN, INPUT);             // released (open-drain style)
#endif
  swdRelease();                               // don't disturb target at boot

  if (!LittleFS.begin(true)) {
    Serial.println("[FS] LittleFS mount failed - downloads will fail");
  } else {
    Serial.printf("[FS] LittleFS %u/%u bytes used\n", (unsigned)LittleFS.usedBytes(),
                  (unsigned)LittleFS.totalBytes());
  }

  g_jobQueue = xQueueCreate(1, sizeof(Job));
  g_statusQueue = xQueueCreate(24, STATUS_LEN);
  xTaskCreatePinnedToCore(ledTask, "led", 2048, nullptr, 1, nullptr, 1);
  xTaskCreatePinnedToCore(workerTask, "flash", 12288, nullptr, 1, nullptr, 1);

#if MQTT_TLS_INSECURE
  g_mqttNet.setInsecure();
#else
  g_mqttNet.setCACert(MQTT_ROOT_CA);
#endif
  g_mqttNet.setHandshakeTimeout(MQTT_TLS_HANDSHAKE_SEC);
  g_mqtt.setServer(ESP32_MQTT_BROKER_HOST, ESP32_MQTT_BROKER_PORT);
  g_mqtt.setKeepAlive(EC600N_MQTT_KEEPALIVE_SEC);
  g_mqtt.setSocketTimeout(MQTT_TLS_HANDSHAKE_SEC);
  g_mqtt.setBufferSize(1024);
  g_mqtt.setCallback(onMqttMessage);

  WiFi.persistent(false);
  WiFi.mode(WIFI_STA);                        // STA only: no AP, no web server
  WiFi.setAutoReconnect(true);
  wifiBegin();
}

void loop() {
  const uint32_t now = millis();

  serviceWifi(now);
  if (g_wifiUp) serviceMqtt(now);
  publishPendingStatus();
  serviceSerial();

#if EC600N_RST_PIN >= 0
  if (g_ecResetUntil && (int32_t)(now - g_ecResetUntil) >= 0) {
    digitalWrite(EC600N_RST_PIN, !EC600N_RST_ACTIVE_LEVEL);
    g_ecResetUntil = 0;
    Serial.println("[EC600N] reset pulse done");
  }
#endif

  if (g_restartAt && (int32_t)(now - g_restartAt) >= 0) {
    publishPendingStatus();
    g_mqtt.disconnect();
    delay(100);
    ESP.restart();
  }

  delay(5);
}
