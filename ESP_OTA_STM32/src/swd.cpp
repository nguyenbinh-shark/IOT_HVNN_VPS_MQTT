#include "swd.h"
#include "config.h"

#include <driver/gpio.h>
#include <soc/gpio_struct.h>

// Pins 18/19 both live in the low 32-bit GPIO bank, so the write-1-to-set /
// write-1-to-clear registers give single-cycle edges.
#define DIO_BIT   (1UL << SWD_PIN_SWDIO)
#define CLK_BIT   (1UL << SWD_PIN_SWCLK)

#define DIO_HIGH()  do { GPIO.out_w1ts = DIO_BIT; } while (0)
#define DIO_LOW()   do { GPIO.out_w1tc = DIO_BIT; } while (0)
#define CLK_HIGH()  do { GPIO.out_w1ts = CLK_BIT; } while (0)
#define CLK_LOW()   do { GPIO.out_w1tc = CLK_BIT; } while (0)
#define DIO_READ()  ((GPIO.in & DIO_BIT) != 0)
#define DIO_DRIVE() do { GPIO.enable_w1ts = DIO_BIT; } while (0)
#define DIO_FLOAT() do { GPIO.enable_w1tc = DIO_BIT; } while (0)

// Half-period padding. SWD_CLOCK_DELAY counts NOPs inside a loop, so the real
// half period is a NOP plus loop overhead (roughly 3-4 cycles each). 16 puts
// SWCLK near 2 MHz, a safe default for 15 cm jumper leads. If IDCODE reads are
// unreliable, raise it; for short wires you can lower it to go faster.
#ifndef SWD_CLOCK_DELAY
#define SWD_CLOCK_DELAY 16
#endif

static int s_lastError = 0;

static inline void swdDelay() {
  for (int i = 0; i < SWD_CLOCK_DELAY; i++) {
    __asm__ __volatile__("nop");
  }
}

// Host drives one bit: data changes while SWCLK is low, target samples rising.
static inline void swdWriteBit(int bit) {
  if (bit) DIO_HIGH(); else DIO_LOW();
  swdDelay();
  CLK_HIGH();
  swdDelay();
  CLK_LOW();
  swdDelay();
}

// Target drives one bit: sample while SWCLK is high.
static inline int swdReadBit() {
  CLK_HIGH();
  swdDelay();
  int bit = DIO_READ();
  CLK_LOW();
  swdDelay();
  return bit;
}

static inline void swdClockPulse() {
  CLK_HIGH();
  swdDelay();
  CLK_LOW();
  swdDelay();
}

void swdInit() {
  pinMode(SWD_PIN_SWCLK, OUTPUT);
  pinMode(SWD_PIN_SWDIO, OUTPUT);

  // SWDIO is bidirectional: a pull-up keeps the turnaround phase from floating.
  gpio_pullup_en((gpio_num_t)SWD_PIN_SWDIO);

  CLK_LOW();
  DIO_DRIVE();
  DIO_LOW();
  s_lastError = 0;
}

void swdLineReset() {
  // At least 50 clocks with SWDIO high selects the debug port.
  DIO_DRIVE();
  DIO_HIGH();
  for (int i = 0; i < 60; i++) {
    swdClockPulse();
  }
  // Then at least two idle clocks with the line low.
  DIO_LOW();
  swdClockPulse();
  swdClockPulse();
}

void swdJtagToSwd() {
  // 0xE79E transmitted LSB first, 16 bits.
  DIO_DRIVE();
  for (int i = 0; i < 16; i++) {
    swdWriteBit((0xE79E >> i) & 1);
  }
}

static uint8_t buildRequest(bool ap, bool read, uint8_t addr) {
  uint8_t req = 0x81;                            // start=1, park=1
  if (ap)   req |= 0x02;                         // APnDP
  if (read) req |= 0x04;                         // RnW
  if (addr & 0x04) req |= 0x08;                  // A2
  if (addr & 0x08) req |= 0x10;                  // A3
  // Parity covers APnDP, RnW, A2, A3 (bits 1-4), not start/stop/park.
  if (__builtin_popcount(req & 0x1E) & 1) {
    req |= 0x20;
  }
  return req;
}

// Read the 3-bit ACK. The host must have released SWDIO first.
static int readAck() {
  int ack = 0;
  for (int i = 0; i < 3; i++) {
    ack |= swdReadBit() << i;
  }
  return ack;
}

// One raw SWD transfer. addr is the byte address of the register (0x00..0x0C).
// addr values above 0x0C are masked, since only A[3:2] are transmitted.
// timeoutMs bounds the WAIT/FAULT retry loop, because a single 32-bit flash
// word program can hold the AP in WAIT for tens of microseconds.
static int swdTransfer(bool ap, bool read, uint8_t addr, uint32_t* data, uint32_t timeoutMs) {
  uint8_t req = buildRequest(ap, read, addr & 0x0C);
  uint32_t deadline = millis() + timeoutMs;

  for (;;) {
    bool retryable = true;

    // Request phase: host drives 8 bits.
    DIO_DRIVE();
    DIO_LOW();
    for (int i = 0; i < 8; i++) {
      swdWriteBit((req >> i) & 1);
    }

    // Turnaround: release the line so the target can drive ACK.
    DIO_FLOAT();
    swdClockPulse();

    int ack = readAck();

    if (ack == SWD_OK) {
      if (read) {
        // The target keeps driving: 32 data bits then a parity bit. There is
        // no turnaround between ACK and the start of the data phase.
        uint32_t value = 0;
        for (int i = 0; i < 32; i++) {
          value |= (uint32_t)swdReadBit() << i;
        }
        int parity = swdReadBit();

        // Turnaround back to the host, then idle clocks with the line low.
        swdClockPulse();
        DIO_DRIVE();
        DIO_LOW();
        swdClockPulse();
        swdClockPulse();

        if ((__builtin_popcount(value) & 1) != parity) {
          // A corrupted payload is worth another attempt: signal integrity
          // problems are usually transient.
          s_lastError = SWD_ERR_PARITY;
          retryable = true;
        } else {
          if (data) *data = value;
          return SWD_OK;
        }
      } else {
        // Write phase: one turnaround clock, then 32 data bits + parity.
        swdClockPulse();
        DIO_DRIVE();
        uint32_t value = data ? *data : 0;
        for (int i = 0; i < 32; i++) {
          swdWriteBit((value >> i) & 1);
        }
        swdWriteBit(__builtin_popcount(value) & 1);
        DIO_LOW();
        swdClockPulse();
        swdClockPulse();
        return SWD_OK;
      }
    } else {
      // WAIT or FAULT: there is no data phase. Clock the line back to idle.
      DIO_FLOAT();
      swdClockPulse();

      if (ack == SWD_WAIT) {
        // The AP answers WAIT while the flash controller is busy.
        s_lastError = SWD_WAIT;
        retryable = true;
      } else if (ack == SWD_FAULT) {
        // A sticky error is cleared here, so the retry has a chance.
        s_lastError = SWD_FAULT;
        swdClearErrors();
        retryable = true;
      } else {
        // 0b000 (line stuck low) or 0b111 (line stuck high): no target.
        s_lastError = SWD_ERR_NOACK;
        return s_lastError;
      }
    }

    if (!retryable) break;
    if ((int32_t)(millis() - deadline) >= 0) break;
    delayMicroseconds(2);
  }

  return s_lastError;
}

// Write DP ABORT to clear sticky errors. Deliberately does not call
// swdTransfer, so a FAULT cannot recurse back into itself.
void swdClearErrors() {
  uint8_t req = buildRequest(false, false, SWD_DP_ABORT);

  DIO_DRIVE();
  DIO_LOW();
  for (int i = 0; i < 8; i++) swdWriteBit((req >> i) & 1);

  DIO_FLOAT();
  swdClockPulse();

  if (readAck() == SWD_OK) {
    swdClockPulse();
    DIO_DRIVE();
    uint32_t abort = SWD_ABORT_CLEAR_ALL;
    for (int i = 0; i < 32; i++) swdWriteBit((abort >> i) & 1);
    swdWriteBit(__builtin_popcount(abort) & 1);
    DIO_LOW();
    swdClockPulse();
  } else {
    DIO_FLOAT();
    swdClockPulse();
  }

  DIO_DRIVE();
  DIO_LOW();
}

// DP registers answer immediately; a short bound is plenty.
#define SWD_DP_TIMEOUT_MS   50

// AP transfers can be held in WAIT while the flash controller programs a
// word or a sector. F4 sector erase stalls the bus for up to ~1 s, so leave a
// generous bound and let the flash layer's own timeouts give up first.
#define SWD_AP_TIMEOUT_MS   1000

bool swdReadDP(uint8_t addr, uint32_t* out) {
  return swdTransfer(false, true, addr, out, SWD_DP_TIMEOUT_MS) == SWD_OK;
}

bool swdWriteDP(uint8_t addr, uint32_t val) {
  return swdTransfer(false, false, addr, &val, SWD_DP_TIMEOUT_MS) == SWD_OK;
}

bool swdReadAP(uint8_t addr, uint32_t* out) {
  // AP reads are posted: the first access returns stale data, and the result
  // of the transfer lands in DP RDBUFF.
  uint32_t ignored = 0;
  if (swdTransfer(true, true, addr, &ignored, SWD_AP_TIMEOUT_MS) != SWD_OK) {
    return false;
  }
  return swdTransfer(false, true, SWD_DP_RDBUFF, out, SWD_DP_TIMEOUT_MS) == SWD_OK;
}

bool swdWriteAP(uint8_t addr, uint32_t val) {
  return swdTransfer(true, false, addr, &val, SWD_AP_TIMEOUT_MS) == SWD_OK;
}

uint32_t swdConnect() {
  for (int attempt = 0; attempt < 4; attempt++) {
    swdLineReset();
    swdJtagToSwd();
    swdLineReset();

    // Read IDCODE before touching SELECT: that is the documented order, and
    // SELECT is not valid until the DP has answered.
    uint32_t idcode = 0;
    if (swdReadDP(SWD_DP_IDCODE, &idcode) &&
        idcode != 0x00000000 && idcode != 0xFFFFFFFF) {
      swdWriteDP(SWD_DP_SELECT, 0x00000000);
      return idcode;
    }

    delay(5);
  }
  s_lastError = SWD_ERR_NOACK;
  return 0;
}

bool swdPowerUp() {
  // CDBGPWRUPREQ | CSYSPWRUPREQ.
  if (!swdWriteDP(SWD_DP_CTRL_STAT, 0x50000000UL)) return false;

  // Wait for CSYSPWRUPACK | CDBGPWRUPACK.
  for (int i = 0; i < 200; i++) {
    uint32_t stat = 0;
    if (swdReadDP(SWD_DP_CTRL_STAT, &stat) && (stat & 0xA0000000UL) == 0xA0000000UL) {
      return true;
    }
    delay(1);
  }
  return false;
}

bool swdSetTransferSize(int bits) {
  uint32_t csw;
  switch (bits) {
    case 8:  csw = 0x23000010UL; break;
    case 16: csw = 0x23000011UL; break;
    default: csw = SWD_CSW_32BIT_INC; break;
  }
  return swdWriteAP(SWD_AP_CSW, csw);
}

bool memRead32(uint32_t addr, uint32_t* out) {
  if (!swdWriteAP(SWD_AP_TAR, addr)) return false;
  return swdReadAP(SWD_AP_DRW, out);
}

bool memWrite32(uint32_t addr, uint32_t val) {
  if (!swdWriteAP(SWD_AP_TAR, addr)) return false;
  if (!swdWriteAP(SWD_AP_DRW, val)) return false;
  // A DP RDBUFF read flushes the posted AP write.
  uint32_t ignored = 0;
  swdReadDP(SWD_DP_RDBUFF, &ignored);
  return true;
}

int swdLastError() {
  return s_lastError;
}
