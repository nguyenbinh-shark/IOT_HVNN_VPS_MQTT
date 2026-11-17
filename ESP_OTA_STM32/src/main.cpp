#include <Arduino.h>
#include <WiFi.h>
#include <ESPmDNS.h>
#include <WebServer.h>
#include <LittleFS.h>
#include <freertos/FreeRTOS.h>
#include <freertos/task.h>
#include <freertos/queue.h>

#include "config.h"
#include "swd.h"
#include "stm32_flash.h"

// ---- Shared status -------------------------------------------------------
enum FlashState {
  ST_IDLE,
  ST_RECEIVING,
  ST_ERASING,
  ST_PROGRAMMING,
  ST_VERIFYING,
  ST_DONE,
  ST_ERROR,
};

enum Command {
  CMD_FLASH,
  CMD_ERASE,
  CMD_RESET,
};

static volatile FlashState s_state = ST_IDLE;
static volatile int  s_progress = 0;      // 0..100
static volatile bool s_busy = false;
static char  s_error[96] = "";
static uint32_t s_idcode = 0;
static char  s_chip[28] = "not connected";
static uint32_t s_capacity = 256 * 1024;
static volatile uint32_t s_speedBps = 0;

static WebServer server(80);
static QueueHandle_t s_cmdQueue = nullptr;
static File s_upload;
static bool s_uploadReject = false;
static uint32_t s_uploadBytes = 0;

#if defined(OTA_BASIC_AUTH_USER)
#define AUTH_REQUIRED 1
#else
#define AUTH_REQUIRED 0
#endif

static void setError(const char* msg) {
  snprintf(s_error, sizeof(s_error), "%s", msg);
  s_state = ST_ERROR;
  s_progress = 0;
}

static void setProgress(int pct) {
  if (pct < 0) pct = 0;
  if (pct > 100) pct = 100;
  s_progress = pct;
}

// ---- Target helpers ------------------------------------------------------

// Connect and read the chip identity, then release the core so a simple probe
// never leaves the target frozen.
static bool ensureTarget(char* err, size_t errLen) {
  Stm32Info info;
  if (!stm32Connect(&info, err, errLen)) {
    return false;
  }

  s_idcode = info.idcode;
  s_capacity = info.flashSize;
  snprintf(s_chip, sizeof(s_chip), "%s", info.name);

  if (info.rdpActive) {
    stm32Resume();
    snprintf(err, errLen, "read-out protection active (mass erase required)");
    return false;
  }
  return true;
}

// Probe used by /info and the boot banner: identify, then resume the core.
static bool probeAndResume(char* err, size_t errLen) {
  bool ok = ensureTarget(err, errLen);
  stm32Resume();
  return ok;
}

// Program the saved image, then read it back and compare.
static void doFlash() {
  char err[96];

  s_state = ST_PROGRAMMING;
  setProgress(0);

  if (!ensureTarget(err, sizeof(err))) {
    setError(err);
    return;
  }

  File f = LittleFS.open(UPLOAD_PATH, "r");
  if (!f) {
    // Never leave the target halted: it was running its old firmware.
    stm32Resume();
    setError("stored image missing");
    return;
  }

  uint32_t size = f.size();
  if (size == 0) {
    f.close();
    stm32Resume();
    setError("image is empty");
    return;
  }
  if (size > s_capacity) {
    f.close();
    stm32Resume();
    snprintf(err, sizeof(err), "image %u B > flash %u B",
             (unsigned)size, (unsigned)s_capacity);
    setError(err);
    return;
  }

  // Phase boundaries so the bar advances monotonically across the whole job.
  const int ERASE_END = 10;
  const int PROG_END = 80;

  // ---- Erase ----
  s_state = ST_ERASING;
  if (!stm32EraseRange(size, [](uint32_t done, uint32_t all) {
        setProgress((int)(10 + (uint64_t)done * 10 / all));
      }, err, sizeof(err))) {
    f.close();
    stm32Resume();
    setError(err);
    return;
  }
  setProgress(ERASE_END);

  // ---- Program ----
  s_state = ST_PROGRAMMING;
  const size_t CHUNK = 1024;
  uint8_t buf[CHUNK];
  uint32_t offset = 0;
  uint32_t started = millis();

  while (offset < size) {
    size_t want = (size - offset < CHUNK) ? (size - offset) : CHUNK;
    size_t got = f.read(buf, want);
    if (got != want) {
      f.close();
      stm32Resume();
      setError("read error from LittleFS");
      return;
    }
    if (!stm32ProgramChunk(offset, buf, got)) {
      stm32FlushProgram(err, sizeof(err));
      f.close();
      stm32Resume();
      setError("SWD write failed during programming");
      return;
    }
    offset += got;
    setProgress(ERASE_END + (int)((uint64_t)offset * (PROG_END - ERASE_END) / size));
    // Feed the idle task so the ESP32 watchdog stays happy.
    vTaskDelay(1);
  }

  if (!stm32FlushProgram(err, sizeof(err))) {
    f.close();
    stm32Resume();
    setError(err);
    return;
  }

  uint32_t elapsed = millis() - started;
  s_speedBps = (elapsed > 0) ? (uint32_t)((uint64_t)size * 1000 / elapsed) : 0;
  setProgress(PROG_END);

  // ---- Verify ----
  s_state = ST_VERIFYING;

  f.seek(0, SeekSet);
  offset = 0;
  while (offset < size) {
    size_t want = (size - offset < CHUNK) ? (size - offset) : CHUNK;
    size_t got = f.read(buf, want);
    if (got != want) {
      f.close();
      stm32Resume();
      setError("read error from LittleFS");
      return;
    }
    if (!stm32VerifyChunk(offset, buf, got)) {
      f.close();
      stm32Resume();
      snprintf(err, sizeof(err), "verify mismatch at 0x%08X",
               (unsigned)(STM32_FLASH_BASE + offset));
      setError(err);
      return;
    }
    offset += got;
    setProgress(PROG_END + (int)((uint64_t)offset * (99 - PROG_END) / size));
    vTaskDelay(1);
  }

  f.close();

  // ---- Boot the new image ----
  stm32ResetAndRun();
  s_idcode = 0;
  snprintf(s_chip, sizeof(s_chip), "not connected");

  setProgress(100);
  s_error[0] = '\0';
  s_state = ST_DONE;
}

static void doErase() {
  char err[96];
  s_state = ST_ERASING;
  setProgress(0);

  if (!ensureTarget(err, sizeof(err))) {
    setError(err);
    return;
  }

  uint32_t total = s_capacity;
  bool ok = stm32EraseRange(total, [](uint32_t done, uint32_t all) {
    setProgress((int)((uint64_t)done * 100 / all));
  }, err, sizeof(err));

  if (!ok) {
    // The core is halted; let the old firmware carry on running.
    stm32Resume();
    setError(err);
    return;
  }

  stm32ResetAndRun();
  s_idcode = 0;
  snprintf(s_chip, sizeof(s_chip), "not connected");
  setProgress(100);
  s_state = ST_DONE;
}

static void doReset() {
  char err[96];
  if (!ensureTarget(err, sizeof(err))) {
    setError(err);
    return;
  }
  stm32ResetAndRun();
  s_idcode = 0;
  snprintf(s_chip, sizeof(s_chip), "not connected");
  s_error[0] = '\0';
  s_state = ST_DONE;
}

// Long operations live here so the HTTP handlers never block on SWD.
static void flashTask(void* arg) {
  (void)arg;
  for (;;) {
    uint8_t cmd = 0;
    if (xQueueReceive(s_cmdQueue, &cmd, portMAX_DELAY) != pdTRUE) continue;

    // s_busy was already claimed by enqueue().
    s_error[0] = '\0';

    if (cmd == CMD_FLASH)      doFlash();
    else if (cmd == CMD_ERASE) doErase();
    else                       doReset();

    s_busy = false;
    vTaskDelay(pdMS_TO_TICKS(10));
  }
}

static bool enqueue(uint8_t cmd) {
  if (s_busy || !s_cmdQueue) return false;

  // Claim the flag before the task can pick the command up, so an /info probe
  // cannot reach the SWD bus in between.
  s_busy = true;
  s_error[0] = '\0';
  s_progress = 0;
  s_speedBps = 0;
  s_state = (cmd == CMD_FLASH) ? ST_PROGRAMMING
          : (cmd == CMD_ERASE) ? ST_ERASING
                               : ST_IDLE;

  if (xQueueSend(s_cmdQueue, &cmd, 0) != pdTRUE) {
    s_busy = false;
    return false;
  }
  return true;
}

// ---- HTTP -----------------------------------------------------------------

static bool checkAuth() {
#if AUTH_REQUIRED
  if (!server.authenticate(OTA_BASIC_AUTH_USER, OTA_BASIC_AUTH_PASS)) {
    server.requestAuthentication();
    return false;
  }
#endif
  return true;
}

static void handleRoot() {
  if (!checkAuth()) return;
  File f = LittleFS.open("/index.html", "r");
  if (!f) {
    server.send(500, "text/plain", "index.html missing (run 'pio run -t uploadfs')");
    return;
  }
  server.streamFile(f, "text/html");
  f.close();
}

static void handleUploadData() {
  HTTPUpload& up = server.upload();

  if (up.status == UPLOAD_FILE_START) {
    s_uploadReject = false;
    s_uploadBytes = 0;

    if (s_busy) {
      s_uploadReject = true;
      return;
    }
    s_state = ST_RECEIVING;
    s_progress = 0;
    s_error[0] = '\0';

    LittleFS.remove(UPLOAD_PATH);
    s_upload = LittleFS.open(UPLOAD_PATH, "w");
    if (!s_upload) {
      s_uploadReject = true;
      setError("cannot open LittleFS for writing");
    }
  } else if (up.status == UPLOAD_FILE_WRITE) {
    if (s_uploadReject) return;

    s_uploadBytes += up.currentSize;
    if (s_uploadBytes > s_capacity) {
      s_uploadReject = true;
      s_upload.close();
      LittleFS.remove(UPLOAD_PATH);
      setError("file exceeds target flash size");
      return;
    }
    if (s_upload && s_upload.write(up.buf, up.currentSize) != up.currentSize) {
      s_uploadReject = true;
      s_upload.close();
      setError("LittleFS write failed (disk full?)");
    }
  } else if (up.status == UPLOAD_FILE_END) {
    if (s_upload) s_upload.close();
  } else if (up.status == UPLOAD_FILE_ABORTED) {
    if (s_upload) s_upload.close();
    s_uploadReject = true;
    setError("upload aborted");
  }
}

static void handleUploadDone() {
  if (!checkAuth()) return;

  if (s_uploadReject) {
    server.send(400, "application/json", "{\"ok\":false}");
    return;
  }
  if (s_uploadBytes == 0) {
    setError("empty file");
    server.send(400, "application/json", "{\"ok\":false}");
    return;
  }

  if (!enqueue(CMD_FLASH)) {
    server.send(409, "application/json", "{\"ok\":false,\"error\":\"busy\"}");
    return;
  }
  server.send(200, "application/json", "{\"ok\":true}");
}

static void handleStatus() {
  if (!checkAuth()) return;

  const char* state = "idle";
  switch (s_state) {
    case ST_RECEIVING:   state = "receiving"; break;
    case ST_ERASING:     state = "erasing"; break;
    case ST_PROGRAMMING: state = "programming"; break;
    case ST_VERIFYING:   state = "verifying"; break;
    case ST_DONE:        state = "done"; break;
    case ST_ERROR:       state = "error"; break;
    default:             state = "idle"; break;
  }

  char json[320];
  snprintf(json, sizeof(json),
           "{\"state\":\"%s\",\"progress\":%d,\"busy\":%s,"
           "\"idcode\":\"0x%08X\",\"chip\":\"%s\",\"flash\":%u,"
           "\"speed\":%u,\"error\":\"%s\"}",
           state, (int)s_progress, s_busy ? "true" : "false",
           (unsigned)s_idcode, s_chip, (unsigned)s_capacity,
           (unsigned)s_speedBps, s_error);

  server.send(200, "application/json", json);
}

static void handleInfo() {
  if (!checkAuth()) return;

  // The flash task owns the SWD bus while an operation is running.
  if (s_busy) {
    server.send(409, "application/json", "{\"ok\":false,\"error\":\"busy\"}");
    return;
  }

  char err[96];
  char json[224];
  if (!probeAndResume(err, sizeof(err))) {
    snprintf(json, sizeof(json),
             "{\"ok\":false,\"error\":\"%s\"}", err);
    server.send(503, "application/json", json);
    return;
  }

  snprintf(json, sizeof(json),
           "{\"ok\":true,\"idcode\":\"0x%08X\",\"chip\":\"%s\","
           "\"flash\":%u,\"base\":\"0x%08X\"}",
           (unsigned)s_idcode, s_chip, (unsigned)s_capacity,
           (unsigned)STM32_FLASH_BASE);
  server.send(200, "application/json", json);
}

static void handleErase() {
  if (!checkAuth()) return;
  if (!enqueue(CMD_ERASE)) {
    server.send(409, "application/json", "{\"ok\":false,\"error\":\"busy\"}");
    return;
  }
  server.send(200, "application/json", "{\"ok\":true}");
}

static void handleReset() {
  if (!checkAuth()) return;
  if (!enqueue(CMD_RESET)) {
    server.send(409, "application/json", "{\"ok\":false,\"error\":\"busy\"}");
    return;
  }
  server.send(200, "application/json", "{\"ok\":true}");
}

// ---- Setup ---------------------------------------------------------------

static void startAccessPoint() {
  WiFi.mode(WIFI_AP);
  WiFi.softAP(AP_SSID, strlen(AP_PASSWORD) ? AP_PASSWORD : nullptr);
  Serial.printf("AP started: %s  ->  http://%s/\n",
                AP_SSID, WiFi.softAPIP().toString().c_str());
}

static bool connectSta() {
  if (strlen(WIFI_SSID) == 0 || strcmp(WIFI_SSID, "YOUR_WIFI") == 0) {
    return false;
  }

  WiFi.mode(WIFI_STA);
  // Set DHCP hostname before WiFi.begin() so the router lists MDNS_HOSTNAME.
  WiFi.setHostname(MDNS_HOSTNAME);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  uint32_t deadline = millis() + STA_TIMEOUT_MS;
  while (WiFi.status() != WL_CONNECTED && (int32_t)(millis() - deadline) < 0) {
    delay(250);
    Serial.print('.');
  }
  Serial.println();

  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("STA connect failed, using AP fallback");
    return false;
  }

  Serial.print("Connected: http://");
  Serial.println(WiFi.localIP());
  return true;
}

static void startMdns() {
  if (MDNS.begin(MDNS_HOSTNAME)) {
    MDNS.addService("http", "tcp", 80);
    Serial.printf("mDNS: http://%s.local/\n", MDNS_HOSTNAME);
  } else {
    Serial.println("mDNS start failed");
  }
}

static void probeTarget() {
  char err[96];
  if (probeAndResume(err, sizeof(err))) {
    Serial.printf("Target: %s  IDCODE=0x%08X  flash=%u KB\n",
                  s_chip, (unsigned)s_idcode, (unsigned)(s_capacity / 1024));
  } else {
    Serial.printf("Target not detected: %s\n", err);
    s_error[0] = '\0';
    s_state = ST_IDLE;
  }
}

void setup() {
  Serial.begin(115200);
  delay(200);
  Serial.println();
  Serial.println("ESP32 -> STM32 SWD flasher");

  if (!LittleFS.begin(true)) {
    Serial.println("LittleFS mount failed");
  }

  s_cmdQueue = xQueueCreate(4, sizeof(uint8_t));
  // Same core and same priority as loopTask(): equal-priority tasks time-slice,
  // so /status keeps answering while the flashing runs.
  xTaskCreatePinnedToCore(flashTask, "flash", 8192, nullptr, 1, nullptr, 1);

  bool sta = connectSta();
  if (!sta) startAccessPoint();
  startMdns();

  probeTarget();

  server.on("/", HTTP_GET, handleRoot);
  server.on("/info", HTTP_GET, handleInfo);
  server.on("/status", HTTP_GET, handleStatus);
  server.on("/upload", HTTP_POST, handleUploadDone, handleUploadData);
  server.on("/erase", HTTP_POST, handleErase);
  server.on("/reset", HTTP_POST, handleReset);
  server.onNotFound([]() {
    server.send(404, "text/plain", "not found");
  });
  server.begin();

  Serial.println("HTTP server ready");
}

void loop() {
  server.handleClient();
  delay(1);
}
