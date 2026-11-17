#pragma once

#include <Arduino.h>

// ADIv5 DP register addresses (A[3:2] encoded as 0x00/0x04/0x08/0x0C).
#define SWD_DP_IDCODE    0x00
#define SWD_DP_ABORT     0x00
#define SWD_DP_CTRL_STAT 0x04
#define SWD_DP_SELECT    0x08
#define SWD_DP_RDBUFF    0x0C

// MEM-AP register addresses.
#define SWD_AP_CSW       0x00
#define SWD_AP_TAR       0x04
#define SWD_AP_DRW       0x0C

// CSW: 32-bit access, single address increment, privileged/non-secure.
#define SWD_CSW_32BIT_INC 0x23000012UL

#define SWD_OK          0x01
#define SWD_WAIT        0x02
#define SWD_FAULT       0x04
#define SWD_ERR_PARITY  (-1)
#define SWD_ERR_NOACK   (-2)
#define SWD_ERR_TIMEOUT (-3)

// Clear every sticky error in the DP (WDERR/STKERR/STKCMP/DAPABORT).
#define SWD_ABORT_CLEAR_ALL 0x1EUL

void swdInit();
void swdLineReset();
void swdJtagToSwd();

// Full connect sequence. Returns the DP IDCODE, or 0 on failure.
uint32_t swdConnect();

bool swdReadDP(uint8_t addr, uint32_t* out);
bool swdWriteDP(uint8_t addr, uint32_t val);

// Write DP ABORT to clear sticky errors after a FAULT response.
void swdClearErrors();

// Power up the debug domain and wait for the CSYSPWRUPACK/ CDBGPWRUPACK bits.
bool swdPowerUp();

// AP read that also performs the RDBUFF fetch, so the result is final.
bool swdReadAP(uint8_t addr, uint32_t* out);
bool swdWriteAP(uint8_t addr, uint32_t val);

bool swdSetTransferSize(int bits);

bool memRead32(uint32_t addr, uint32_t* out);
bool memWrite32(uint32_t addr, uint32_t val);

// Last error code from the transfer layer (SWD_ERR_* or an ACK value).
int swdLastError();
