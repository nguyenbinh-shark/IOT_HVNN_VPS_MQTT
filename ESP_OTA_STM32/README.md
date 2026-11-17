# ESP32 → STM32F401 Wireless Flasher (SWD)

An ESP32-WROOM-32D acts as a WiFi programmer for an **STM32F401RCT6**. Open a web
page, upload a `.bin`, and the ESP32 writes it into the STM32 over SWD — no
ST-Link needed.

## Wiring

| ESP32 | STM32F401 | Notes |
|-------|-----------|-------|
| GPIO18 | PA13 (SWDIO) | bidirectional data |
| GPIO19 | PA14 (SWCLK) | clock |
| GND | GND | **required** |
| 3V3 | 3V3 | only if the target is not separately powered |

Keep the leads under 15 cm, use 3.3 V logic only, and share ground.
If IDCODE reads are flaky, add a 10–100 kΩ pull-up from SWDIO to 3V3, or raise
`SWD_CLOCK_DELAY` in `src/swd.cpp` to slow the clock.

## Build and flash

```bash
pio run                 # build the firmware
pio run -t upload       # flash the ESP32
pio run -t uploadfs     # flash data/index.html into LittleFS (required once)
pio device monitor      # 115200 baud
```

`uploadfs` is required: the upload page lives in LittleFS.

## Configure WiFi

Edit `src/config.h`:

```c
#define WIFI_SSID     "your-network"
#define WIFI_PASSWORD "your-password"
```

If the connection fails within 15 s the ESP32 starts its own AP instead:
SSID `ESP32-STM32-OTA`, password `stm32ota123`. The serial log prints the AP IP.

Then browse to `http://stm32ota.local` (or the printed IP).

## Using it

1. **Detect** — connects over SWD and shows chip, IDCODE and flash size.
2. Pick a `.bin` and press **Flash** — the ESP32 saves it to LittleFS, erases the
   necessary sectors, programs it, reads it back to verify, then resets the target.
3. The progress bar tracks upload, erase, program and verify separately.
4. **Erase chip** wipes the whole target flash. **Reset** restarts the STM32.

The flashing speed (KB/s) is reported once programming completes.

## Programmatic use

```bash
curl -F "firmware=@build/app.bin" http://stm32ota.local/upload
curl http://stm32ota.local/status
curl -X POST http://stm32ota.local/erase
curl -X POST http://stm32ota.local/reset
```

`/status` returns:

```json
{"state":"programming","progress":42,"busy":true,
 "idcode":"0x2BA01477","chip":"STM32F401xB/C","flash":262144,
 "speed":0,"error":""}
```

`state` is one of `idle`, `receiving`, `erasing`, `programming`, `verifying`,
`done`, `error`.

## Optional HTTP Basic Auth

Add to the `[env:esp32dev]` section of `platformio.ini`:

```ini
build_flags =
    -DCORE_DEBUG_LEVEL=1
    -DOTA_BASIC_AUTH_USER='"admin"'
    -DOTA_BASIC_AUTH_PASS='"secret"'
```

Every route then requires the credentials.

## How it works

- `src/swd.cpp` — SWD bit-banged on GPIO18/19 using direct GPIO register writes.
  Handles request parity, turnaround, ACK, WAIT/FAULT retries, and the posted-AP
  read through RDBUFF.
- `src/stm32_flash.cpp` — F4 flash controller: unlock, sector erase
  (`SER`/`SNB`/`STRT` with `PSIZE=x32`), 32-bit programming, verify and reset.
  Also identifies the chip via `DBGMCU_IDCODE` and reads the factory flash size.
- `src/main.cpp` — WiFi (STA with AP fallback), mDNS, the HTTP routes, and a
  FreeRTOS task that performs all SWD work off the HTTP callback.
- `data/index.html` — the single-page UI served from LittleFS.

LittleFS stages the upload, so a bad file is rejected before the target is
touched. Flashing happens in a lower-priority peer task, so `/status` keeps
answering while the target is being programmed.

## Limitations

- STM32F4 single-bank flash only (that is what the F401RC has).
- No NRST control: reset uses `AIRCR`/`SYSRESETREQ`, which cannot recover a chip
  whose SWD pins are repurposed as GPIO by its running firmware. Wire NRST to a
  spare GPIO if you need "connect under reset".
- Read-out protection (RDP) is detected and reported but not removed, because
  clearing it mass-erases the chip.
