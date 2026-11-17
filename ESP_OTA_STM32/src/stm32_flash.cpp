#include "stm32_flash.h"
#include "swd.h"

#include <string.h>

// ---- Register map --------------------------------------------------------
#define FLASH_R_BASE      0x40023C00UL
#define FLASH_KEYR        (FLASH_R_BASE + 0x04)
#define FLASH_SR          (FLASH_R_BASE + 0x0C)
#define FLASH_CR          (FLASH_R_BASE + 0x10)
#define FLASH_OPTCR       (FLASH_R_BASE + 0x14)

#define SR_EOP      (1UL << 0)
#define SR_OPERR    (1UL << 1)
#define SR_WRPERR   (1UL << 4)
#define SR_PGAERR   (1UL << 5)
#define SR_PGPERR   (1UL << 6)
#define SR_PGSERR   (1UL << 7)
#define SR_RDERR    (1UL << 8)
#define SR_BSY      (1UL << 16)

#define SR_CLEAR_MASK (SR_EOP | SR_OPERR | SR_WRPERR | SR_PGAERR | SR_PGPERR | SR_PGSERR | SR_RDERR)
#define SR_ERROR_MASK (SR_OPERR | SR_WRPERR | SR_PGAERR | SR_PGPERR | SR_PGSERR | SR_RDERR)

#define CR_PG        (1UL << 0)
#define CR_SER       (1UL << 1)
#define CR_SNB(n)    (((uint32_t)(n) & 0x0F) << 3)
#define CR_PSIZE_X32 (2UL << 8)
#define CR_STRT      (1UL << 16)
#define CR_LOCK      (1UL << 31)

#define DHCSR        0xE000EDF0UL
#define AIRCR        0xE000ED0CUL

// Key 0xA05F in the top half. Bit 0 = C_DEBUGEN, bit 1 = C_HALT.
#define DHCSR_WRITE(v) (0xA05F0000UL | ((v) & 0x0000FFFFUL))
#define DHCSR_DEBUGEN 0x01UL
#define DHCSR_HALT    0x02UL

#define DBGMCU_APB1_FZ  0xE0042008UL
#define DBG_IWDG_STOP   (1UL << 12)
#define DBG_WWDG_STOP   (1UL << 11)

static Stm32Info s_info;
static bool s_unlocked = false;
static bool s_programming = false;

// ---- Helpers -------------------------------------------------------------

static const char* deviceName(uint16_t devId) {
  switch (devId) {
    case 0x423: return "STM32F401xB/C";
    case 0x433: return "STM32F401xD/E";
    case 0x431: return "STM32F411";
    case 0x413: return "STM32F405/407";
    case 0x419: return "STM32F42x/43x";
    case 0x441: return "STM32F412/413";
    case 0x421: return "STM32F446";
    case 0x449: return "STM32F74x/75x";
    case 0x451: return "STM32F76x/77x";
    default:    return "unknown STM32";
  }
}

// While the flash controller is busy it stalls the AHB bus, so the AP answers
// WAIT and memRead32 can fail after exhausting its retries. That means "not
// ready yet", not "broken link", so keep retrying until the deadline.
static bool flashPoll(uint32_t* sr, uint32_t deadline) {
  for (;;) {
    if (memRead32(FLASH_SR, sr)) return true;
    if ((int32_t)(millis() - deadline) > 0) return false;
    delay(1);
  }
}

static bool flashWaitReady(char* err, size_t errLen, uint32_t timeoutMs) {
  uint32_t deadline = millis() + timeoutMs;
  for (;;) {
    uint32_t sr = 0;
    if (!flashPoll(&sr, deadline)) {
      if (err) snprintf(err, errLen, "timed out waiting for flash controller");
      return false;
    }
    if (!(sr & SR_BSY)) {
      if (sr & SR_ERROR_MASK) {
        if (err) snprintf(err, errLen, "flash error (SR=0x%08X)", (unsigned)sr);
        memWrite32(FLASH_SR, SR_CLEAR_MASK);
        return false;
      }
      return true;
    }
    if ((int32_t)(millis() - deadline) > 0) {
      if (err) snprintf(err, errLen, "flash busy timeout");
      return false;
    }
    delay(1);
  }
}

// F4 single-bank geometry: 4 x 16K, 1 x 64K, then 128K sectors.
static bool sectorGeometry(int index, uint32_t* start, uint32_t* size) {
  if (index < 0 || index > 11) return false;

  uint32_t s, sz;
  if (index < 4) {
    sz = 16 * 1024;
    s = (uint32_t)index * sz;
  } else if (index == 4) {
    sz = 64 * 1024;
    s = 4 * 16 * 1024;
  } else {
    sz = 128 * 1024;
    s = 4 * 16 * 1024 + 64 * 1024 + (uint32_t)(index - 5) * sz;
  }

  if (s >= s_info.flashSize) return false;
  *start = s;
  *size = sz;
  return true;
}

// ---- Connect / identify --------------------------------------------------

bool stm32Connect(Stm32Info* info, char* err, size_t errLen) {
  memset(&s_info, 0, sizeof(s_info));
  s_unlocked = false;
  s_programming = false;

  swdInit();

  uint32_t idcode = swdConnect();
  if (idcode == 0) {
    if (err) snprintf(err, errLen, "no SWD target (check SWDIO/SWCLK/GND)");
    return false;
  }
  s_info.idcode = idcode;

  if (!swdPowerUp()) {
    if (err) snprintf(err, errLen, "debug power-up failed (CTRL/STAT)");
    return false;
  }
  swdWriteDP(SWD_DP_SELECT, 0x00000000);
  if (!swdSetTransferSize(32)) {
    if (err) snprintf(err, errLen, "cannot configure MEM-AP");
    return false;
  }

  // Halt the core: it must not execute while its flash is being rewritten.
  if (!memWrite32(DHCSR, DHCSR_WRITE(DHCSR_DEBUGEN | DHCSR_HALT))) {
    if (err) snprintf(err, errLen, "cannot halt core (DHCSR)");
    return false;
  }

  // Freeze the watchdog timers while we hold the device.
  uint32_t apb1fz = 0;
  if (memRead32(DBGMCU_APB1_FZ, &apb1fz)) {
    memWrite32(DBGMCU_APB1_FZ, apb1fz | DBG_IWDG_STOP | DBG_WWDG_STOP);
  }

  uint32_t dbgmcu = 0;
  if (!memRead32(STM32_DBGMCU_IDCODE, &dbgmcu)) {
    // The core is already halted at this point; never leave it frozen.
    memWrite32(DHCSR, DHCSR_WRITE(DHCSR_DEBUGEN));
    if (err) snprintf(err, errLen, "cannot read DBGMCU_IDCODE");
    return false;
  }
  s_info.devId = (uint16_t)(dbgmcu & 0x0FFF);
  s_info.revId = (uint16_t)((dbgmcu >> 16) & 0xFFFF);
  snprintf(s_info.name, sizeof(s_info.name), "%s", deviceName(s_info.devId));

  // FLASH_SIZE is a 16-bit KB count at 0x1FFF7A22.
  const uint32_t sizeReg = STM32_FLASH_SIZE_REG;
  uint32_t sizeword = 0;
  if (memRead32(sizeReg & ~0x3UL, &sizeword)) {
    uint16_t kb = (uint16_t)((sizeword >> ((sizeReg & 0x3UL) * 8)) & 0xFFFF);
    if (kb > 0 && kb <= 2048) {
      s_info.flashSize = (uint32_t)kb * 1024;
    }
  }
  if (s_info.flashSize == 0) {
    s_info.flashSize = 256 * 1024;   // F401RC
  }

  // RDP level 0 reads back as 0xAA on the OPTCR RDP byte.
  uint32_t optcr = 0;
  if (memRead32(FLASH_OPTCR, &optcr)) {
    s_info.rdpActive = ((optcr >> 8) & 0xFF) != 0xAA;
  }

  if (info) *info = s_info;
  return true;
}

// ---- Unlock / lock -------------------------------------------------------

static bool flashUnlock(char* err, size_t errLen) {
  uint32_t cr = 0;
  if (!memRead32(FLASH_CR, &cr)) {
    if (err) snprintf(err, errLen, "cannot read FLASH_CR");
    return false;
  }
  if (!(cr & CR_LOCK)) {
    s_unlocked = true;
    return true;
  }

  if (!memWrite32(FLASH_KEYR, 0x45670123UL) ||
      !memWrite32(FLASH_KEYR, 0xCDEF89ABUL)) {
    if (err) snprintf(err, errLen, "flash unlock write failed");
    return false;
  }

  if (!memRead32(FLASH_CR, &cr) || (cr & CR_LOCK)) {
    if (err) snprintf(err, errLen, "flash still locked (read-out protected?)");
    return false;
  }

  s_unlocked = true;
  return true;
}

static void flashLock() {
  s_programming = false;
  if (!s_unlocked) return;

  uint32_t cr = 0;
  if (memRead32(FLASH_CR, &cr)) {
    memWrite32(FLASH_CR, cr | CR_LOCK);
  }
  s_unlocked = false;
}

// ---- Erase ---------------------------------------------------------------

// RM0090 sequence: select the sector with SER/SNB while STRT is clear, then
// raise STRT in a second write.
static bool eraseSector(int index, char* err, size_t errLen) {
  if (!flashWaitReady(err, errLen, 5000)) return false;
  memWrite32(FLASH_SR, SR_CLEAR_MASK);
  memWrite32(FLASH_CR, CR_PSIZE_X32);   // clear PG/SER/MER/SNB

  if (!memWrite32(FLASH_CR, CR_PSIZE_X32 | CR_SNB(index) | CR_SER)) {
    if (err) snprintf(err, errLen, "cannot select sector %d", index);
    return false;
  }
  if (!memWrite32(FLASH_CR, CR_PSIZE_X32 | CR_SNB(index) | CR_SER | CR_STRT)) {
    if (err) snprintf(err, errLen, "cannot start sector erase");
    return false;
  }

  if (!flashWaitReady(err, errLen, 30000)) return false;

  memWrite32(FLASH_CR, CR_PSIZE_X32);
  return true;
}

bool stm32EraseRange(uint32_t length, Stm32ProgressFn progress, char* err, size_t errLen) {
  if (length == 0) {
    if (err) snprintf(err, errLen, "nothing to erase");
    return false;
  }
  if (length > s_info.flashSize) {
    if (err) snprintf(err, errLen, "image (%u B) exceeds flash (%u B)",
                      (unsigned)length, (unsigned)s_info.flashSize);
    return false;
  }
  if (!flashUnlock(err, errLen)) return false;

  for (int i = 0; i < 12; i++) {
    uint32_t sstart, ssize;
    if (!sectorGeometry(i, &sstart, &ssize)) break;
    if (sstart >= length) break;

    if (!eraseSector(i, err, errLen)) {
      flashLock();
      return false;
    }
    if (progress) {
      uint32_t done = sstart + ssize;
      progress(done < length ? done : length, length);
    }
  }

  flashLock();
  return true;
}

// ---- Program -------------------------------------------------------------

static bool programBegin(char* err, size_t errLen) {
  if (s_programming) return true;
  if (!flashUnlock(err, errLen)) return false;

  if (!flashWaitReady(err, errLen, 5000)) {
    flashLock();
    return false;
  }
  memWrite32(FLASH_SR, SR_CLEAR_MASK);
  if (!memWrite32(FLASH_CR, CR_PSIZE_X32 | CR_PG)) {
    if (err) snprintf(err, errLen, "cannot set PG bit");
    flashLock();
    return false;
  }
  s_programming = true;
  return true;
}

bool stm32ProgramChunk(uint32_t offset, const uint8_t* data, size_t len) {
  if (len == 0) return true;
  if (offset & 0x3) return false;

  // The tail word is padded out to 32 bits, so check the rounded-up extent.
  uint32_t paddedEnd = offset + (uint32_t)(((len + 3) / 4) * 4);
  if (paddedEnd > s_info.flashSize) return false;

  char err[64];
  if (!programBegin(err, sizeof(err))) return false;

  if (!swdWriteAP(SWD_AP_TAR, STM32_FLASH_BASE + offset)) {
    flashLock();
    return false;
  }

  size_t words = (len + 3) / 4;
  for (size_t i = 0; i < words; i++) {
    size_t off = i * 4;
    size_t n = (len - off < 4) ? (len - off) : 4;

    // Erased flash reads 0xFF, so padding the tail is a no-op write.
    uint32_t word = 0xFFFFFFFFUL;
    if (n == 4) {
      word = (uint32_t)data[off] | ((uint32_t)data[off + 1] << 8) |
             ((uint32_t)data[off + 2] << 16) | ((uint32_t)data[off + 3] << 24);
    } else {
      for (size_t k = 0; k < n; k++) {
        word &= ~(0xFFUL << (8 * k));
        word |= (uint32_t)data[off + k] << (8 * k);
      }
    }

    // The AP answers WAIT while the controller is busy; swdWriteAP retries
    // until the word is accepted.
    if (!swdWriteAP(SWD_AP_DRW, word)) {
      flashLock();
      return false;
    }
  }

  return true;
}

bool stm32FlushProgram(char* err, size_t errLen) {
  if (!s_programming) return true;

  bool ok = flashWaitReady(err, errLen, 5000);

  uint32_t sr = 0;
  if (ok && memRead32(FLASH_SR, &sr) && (sr & SR_ERROR_MASK)) {
    if (err) snprintf(err, errLen, "flash program error (SR=0x%08X)", (unsigned)sr);
    ok = false;
  }

  memWrite32(FLASH_SR, SR_CLEAR_MASK);
  memWrite32(FLASH_CR, CR_PSIZE_X32);
  flashLock();
  return ok;
}

// ---- Verify --------------------------------------------------------------

bool stm32VerifyChunk(uint32_t offset, const uint8_t* data, size_t len) {
  if (len == 0) return true;
  if ((offset & 0x3) || offset + len > s_info.flashSize) return false;

  if (!swdWriteAP(SWD_AP_TAR, STM32_FLASH_BASE + offset)) return false;

  size_t words = (len + 3) / 4;
  for (size_t i = 0; i < words; i++) {
    uint32_t got = 0;
    if (!swdReadAP(SWD_AP_DRW, &got)) return false;

    size_t off = i * 4;
    size_t n = (len - off < 4) ? (len - off) : 4;
    for (size_t k = 0; k < n; k++) {
      if (((got >> (8 * k)) & 0xFF) != data[off + k]) return false;
    }
  }
  return true;
}

// ---- Reset / resume ------------------------------------------------------

void stm32Resume() {
  flashLock();
  // Keep the debug unit enabled, clear C_HALT: the core continues from where
  // the probe interrupted it.
  memWrite32(DHCSR, DHCSR_WRITE(DHCSR_DEBUGEN));
}

void stm32ResetAndRun() {
  flashLock();

  // Clear C_HALT first so the core is definitely runnable, then reset.
  memWrite32(DHCSR, DHCSR_WRITE(DHCSR_DEBUGEN));

  // SYSRESETREQ with the 0x05FA key in the top half.
  memWrite32(AIRCR, 0x05FA0004UL);

  // The STM32 drops the debug port during reset; let it boot.
  delay(150);
}
