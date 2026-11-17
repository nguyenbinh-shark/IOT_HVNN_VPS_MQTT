/* Host-only substitutes: no GPIO, modem, network or real RTC access. */
#ifndef HARDWARE_STUBS_H
#define HARDWARE_STUBS_H
#define __MAIN_H
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
typedef struct { int unused; } GPIO_TypeDef;
#define motor_GPIO_Port ((GPIO_TypeDef *)0)
#define valve1_GPIO_Port ((GPIO_TypeDef *)0)
#define valve2_GPIO_Port ((GPIO_TypeDef *)0)
#define valve3_GPIO_Port ((GPIO_TypeDef *)0)
#define motor_Pin 4
#define valve1_Pin 5
#define valve2_Pin 8
#define valve3_Pin 9
#define GPIO_PIN_RESET 0
#define GPIO_PIN_SET 1
static inline void HAL_GPIO_WritePin(GPIO_TypeDef *port, uint16_t pin, int state) { (void)port; (void)pin; (void)state; }
typedef struct { int unused; } ec600n_device_t;
typedef struct { unsigned year, month, day, hour, minute, second; } ec600n_time_t;
#define EC600N_DEVICE_ID "host_test_only"
#define EC600N_OK 0
static inline void ec600n_log(const char *format, ...) { (void)format; }
static inline int ec600n_http_get(ec600n_device_t *d, const char *u, char *b, uint16_t n, unsigned t) { (void)d; (void)u; (void)b; (void)n; (void)t; return -1; }
static inline int ec600n_http_post(ec600n_device_t *d, const char *u, const char *c, const char *p, char *b, uint16_t n, unsigned t) { (void)d; (void)u; (void)c; (void)p; (void)b; (void)n; (void)t; return -1; }
typedef struct { uint8_t Hours, Minutes, Seconds; } RTC_TimeTypeDef;
typedef struct { uint8_t Year, Month, Date; } RTC_DateTypeDef;
extern RTC_TimeTypeDef test_time;
extern RTC_DateTypeDef test_date;
static inline bool rtc_get_time_date(RTC_TimeTypeDef *t, RTC_DateTypeDef *d) { *t = test_time; *d = test_date; return true; }
static inline bool rtc_set_epoch(uint32_t e, int offset) { (void)e; (void)offset; return true; }
static inline bool rtc_set_iso(const char *s) { (void)s; return true; }
static inline bool rtc_set_datetime(unsigned y, unsigned m, unsigned d, unsigned h, unsigned n, unsigned s) { (void)y; (void)m; (void)d; (void)h; (void)n; (void)s; return true; }
static inline void rtc_get_iso_str(char *b, size_t n) { if (n) *b = 0; }
static inline void rtc_get_time_str(char *b, size_t n) { if (n) *b = 0; }
#endif
