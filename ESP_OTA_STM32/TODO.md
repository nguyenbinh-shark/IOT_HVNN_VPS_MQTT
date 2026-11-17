# ESP32 → STM32 Wireless Firmware Upload over SWD — TODO

**Goal:** Use an ESP32-WROOM-32D as a WiFi programmer. You upload an STM32 `.bin` file from a web page, and the ESP32 flashes it into the STM32 over **SWD**.

**Target confirmed:** STM32F401RCT6 — flash base `0x08000000`, 256 KB, DEV_ID `0x423`, F4 sector layout (4 × 16K, 1 × 64K, 3 × 128K), single-bank F4 flash controller (`FLASH_R_BASE 0x40023C00`).

| ESP32 pin | STM32 pin | Function |
|-----------|-----------|----------|
| GPIO18 (D18) | SWDIO (PA13) | SWD data (bidirectional) |
| GPIO19 (D19) | SWCLK (PA14) | SWD clock |
| GND | GND | Common ground (**required**) |
| *(optional)* GPIO21 | NRST | Hardware reset |
| 3V3 | 3V3 | Only if the STM32 board is not powered separately |

> **Implementation note:** the installed Arduino-ESP32 core bundles `WebServer`,
> `LittleFS` and `ESPmDNS`, so this project uses those instead of
> `ESPAsyncWebServer`/`AsyncTCP`. `platformio.ini` therefore has no `lib_deps`.

---

## Phase 0 — Hardware setup
- [x] Confirm which STM32 chip you have. Written down: **STM32F401RCT6**, flash base `0x08000000`, 256 KB, F4 sectors (16K/16K/16K/16K/64K/128K…), F4 flash controller.
- [ ] Wire it up as in the table above. Keep the wires short (under 15 cm).
- [ ] Add a 10k–100k pull-up resistor on SWDIO if the line is unreliable. (An internal pull-up is enabled in software.)
- [ ] Both boards run at 3.3 V. **Do not use 5 V on the signal lines.**
- [ ] (Optional) Connect NRST to a GPIO so you can do a "connect under reset". *(Not implemented — reset is done via AIRCR/SYSRESETREQ.)*

## Phase 1 — Project setup (`platformio.ini`) — done
- [x] Board, framework, `monitor_speed = 115200`, `board_build.filesystem = littlefs`.
- [x] Folder layout: `src/main.cpp`, `src/swd.cpp/.h`, `src/stm32_flash.cpp/.h`, `src/config.h`, `data/index.html`.

## Phase 2 — Low-level SWD driver (`swd.cpp`) — done
- [x] `SWDIO 18`, `SWCLK 19`, via `config.h`.
- [x] Bit-bang with direct GPIO registers (`GPIO.out_w1ts/w1tc`, `GPIO.enable_w1ts/w1tc`, `GPIO.in`).
- [x] `swdLineReset()` (60 clocks high + 2 idle), `swdJtagToSwd()` (`0xE79E`).
- [x] `swdReadDP/WriteDP`, `swdReadAP/WriteAP` with request parity, turnaround, ACK, 32 data bits + parity.
- [x] Retry on WAIT (deadline-based), clear sticky errors on FAULT via `ABORT = 0x1E`.
- [x] Read **DP IDCODE**. ✅ **Milestone 1**
- [x] `swdPowerUp()`: `CTRL/STAT = 0x50000000`, waits for both power-up ACKs.
- [x] MEM-AP setup: `CSW = 0x23000012` (32-bit, auto-increment).
- [x] `memRead32` / `memWrite32` via TAR/DRW (AP reads go through RDBUFF).

## Phase 3 — Core control — done
- [x] Halt core: `DHCSR = 0xA05F0003`.
- [x] Read `DBGMCU_IDCODE` (`0xE0042000`) to detect the chip. ✅ **Milestone 2**
- [x] Reset core via `AIRCR = 0x05FA0004`, then run it (`DHCSR = 0xA05F0001`).
- [x] Freeze IWDG/WWDG via `DBGMCU_APB1_FZ` while the target is held.

## Phase 4 — STM32 flash programming (`stm32_flash.cpp`) — done
- [x] Unlock with `0x45670123`, `0xCDEF89AB`; re-lock with the `LOCK` bit.
- [x] `flashWaitReady()` with `BSY` polling, error-bit decoding and a timeout.
- [x] F4 sector erase (`SER` + `SNB` + `PSIZE=x32`, then `STRT` — per RM0090).
- [x] F4 programming with `PG` + 32-bit words (tail padded with `0xFF`).
- [x] Verify: read the image back word-by-word and compare.
- [x] Reset and run after flashing.
- [ ] Test by flashing a small hard-coded blink binary. ✅ **Milestone 3** *(needs hardware)*
- [ ] (Optional, faster) Flash-loader stub in SRAM.

## Phase 5 — WiFi and web server (`main.cpp`) — done
- [x] STA mode from `config.h`, AP fallback `ESP32-STM32-OTA` after 15 s.
- [x] mDNS: `http://stm32ota.local`.
- [x] Routes: `GET /`, `POST /upload`, `GET /status`, `GET /info`, `POST /erase`, `POST /reset`.
- [x] **Strategy A**: upload to LittleFS (`/firmware.bin`), then flash from the file.
- [x] Reject empty files and files larger than the target flash.
- [x] Flashing runs in a dedicated FreeRTOS task fed by a queue, not in the HTTP callback.

## Phase 6 — Web UI (`data/index.html`) — done
- [x] File picker (drag & drop) accepting `.bin`, plus a Flash button.
- [x] Progress bar: XHR `upload.onprogress`, then `/status` polling.
- [x] Shows chip / IDCODE / flash size / speed, a log area, and Detect / Erase / Reset.
- [ ] Upload it with `pio run -t uploadfs` *(image builds cleanly; needs hardware)*.

## Phase 7 — Robustness and safety — partially done
- [x] Optional HTTP Basic Auth (`-DOTA_BASIC_AUTH_USER=...` build flag).
- [x] RDP detection reported as a clear error.
- [x] Watchdog-safe loops (`vTaskDelay` in the flash task).
- [x] Clear messages: no target, power-up failure, verify mismatch, timeout, oversize.
- [ ] (Optional) ArduinoOTA for updating the ESP32 itself.

## Phase 8 — Testing — needs hardware
- [ ] IDCODE reads correctly 100/100 times
- [ ] Flash blink A, then blink B, verify behaviour changes
- [ ] Flash a large binary (close to full flash)
- [ ] Unplug the target mid-flash and confirm a clean error
- [ ] Measure flashing speed (KB/s) — reported on the web page


---

### References
- ARM Debug Interface v5 (ADIv5) specification, SWD protocol
- STM32F1 Flash Programming Manual **PM0075**; STM32F4 Reference Manual **RM0090** (Flash section)
- Example projects: *ESP32 SWD flasher* / *Blackmagic* / *DAPLink* source code
