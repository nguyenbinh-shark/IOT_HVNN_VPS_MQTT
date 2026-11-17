#pragma once

#include <Arduino.h>

#define STM32_FLASH_BASE   0x08000000UL
#define STM32_DBGMCU_IDCODE 0xE0042000UL
#define STM32_FLASH_SIZE_REG 0x1FFF7A22UL

struct Stm32Info {
  uint32_t idcode;
  uint16_t devId;
  uint16_t revId;
  uint32_t flashSize;     // bytes, from the factory size register
  char     name[28];
  bool     rdpActive;
};

typedef void (*Stm32ProgressFn)(uint32_t done, uint32_t total);

// Connect over SWD, power up the debug domain, halt the core and identify the
// chip. On failure returns false and fills err with a human-readable reason.
// The core is left halted; call stm32Resume() to let it continue.
bool stm32Connect(Stm32Info* info, char* err, size_t errLen);

// Erase every sector covering [0, length) of the target flash.
bool stm32EraseRange(uint32_t length, Stm32ProgressFn progress, char* err, size_t errLen);

// Program one chunk at a flash offset (0 = 0x08000000). The offset must be
// 4-byte aligned; a short tail chunk is padded with 0xFF (a no-op on erased
// flash) so arbitrary image sizes work.
bool stm32ProgramChunk(uint32_t offset, const uint8_t* data, size_t len);
bool stm32FlushProgram(char* err, size_t errLen);

// Read back a chunk and compare it against the source bytes.
bool stm32VerifyChunk(uint32_t offset, const uint8_t* data, size_t len);

// Release the core without resetting it (used after a non-destructive probe).
void stm32Resume();

// Reset the core so it starts running the freshly written image, then release
// the debug domain.
void stm32ResetAndRun();
