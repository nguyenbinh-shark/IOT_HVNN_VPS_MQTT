#include "irrigation_ctrl.h"
#include <assert.h>
#include <stdio.h>
#include <string.h>

RTC_TimeTypeDef test_time = {0};
RTC_DateTypeDef test_date = { .Year = 26, .Month = 11, .Date = 17 };
static int starts = 0;
static void event(const irrigation_event_info_t *ev) {
    if (ev->row == 1 && strcmp(ev->type, "auto_start") == 0) starts++;
}
static void tick(uint8_t hour, uint8_t minute, uint32_t ms) {
    const float soil[] = {70, 70, 70, 70};
    test_time.Hours = hour;
    test_time.Minutes = minute;
    irrigation_step_physics(ms, soil, 25, 70);
}
int main(void) {
    irrigation_init();
    irrigation_set_event_callback(event);
    assert(irrigation_get_config()->scheduleCount == 2);
    assert(irrigation_handle_config("{\"scheduleHour\":[6,12,17],\"scheduleMinute\":[0,30,0],\"row1Mode\":\"duration\",\"row1DurationSec\":1}"));
    irrigation_set_control_mode("auto");
    tick(0, 0, 1000);
    assert(starts == 0); /* Unused array elements must never create midnight slots. */
    tick(12, 30, 1000);
    assert(starts == 1); /* Middle slot, not only the original two slots. */
    tick(12, 30, 1000);
    assert(starts == 1); /* Short cycle must not retrigger in the same minute. */
    assert(irrigation_handle_config("{\"scheduleHour\":[12],\"scheduleMinute\":[30]}"));
    tick(17, 0, 1000);
    assert(starts == 1); /* Shrinking removes the old afternoon slot. */
    test_date.Date++;
    tick(12, 30, 1000);
    assert(starts == 2); /* One slot per day repeats at the same time tomorrow. */
    irrigation_config_t before = *irrigation_get_config();
    const char *invalid[] = {
        "{\"scheduleHour\":[],\"scheduleMinute\":[]}",
        "{\"scheduleHour\":[6],\"scheduleMinute\":[0,0]}",
        "{\"scheduleHour\":[256],\"scheduleMinute\":[0]}",
        "{\"scheduleHour\":[24],\"scheduleMinute\":[0]}",
        "{\"scheduleHour\":[6],\"scheduleMinute\":[60]}",
        "{\"scheduleHour\":[6.5],\"scheduleMinute\":[0]}",
        "{\"scheduleHour\":[-1],\"scheduleMinute\":[0]}",
        "{\"scheduleHour\":[true],\"scheduleMinute\":[0]}",
        "{\"scheduleHour\":[6,6],\"scheduleMinute\":[0,0]}",
        "{\"scheduleHour\":[6]}",
        "{\"scheduleMinute\":[0]}",
        "{\"scheduleHour\":[6,],\"scheduleMinute\":[0]}",
        "{\"scheduleHour\":[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,0],\"scheduleMinute\":[0]}"
    };
    for (unsigned i = 0; i < sizeof(invalid) / sizeof(invalid[0]); i++) {
        assert(!irrigation_handle_config(invalid[i]));
        assert(memcmp(&before, irrigation_get_config(), sizeof(before)) == 0);
    }
    assert(irrigation_handle_config("{\"scheduleHour\":[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23],\"scheduleMinute\":[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]}"));
    assert(irrigation_get_config()->scheduleCount == 24);
    tick(23, 0, 1000);
    assert(starts == 3);
    test_date.Month++;
    test_date.Date = 1;
    tick(0, 0, 1000);
    assert(starts == 4);
    irrigation_set_tank_ok(false);
    tick(1, 0, 1000);
    assert(starts == 4);
    irrigation_set_tank_ok(true);
    irrigation_set_control_mode("manual");
    tick(2, 0, 1000);
    assert(starts == 4);
    assert(irrigation_handle_config("{\"scheduleHour\":[6,17],\"scheduleMinute\":[0,0]}"));
    assert(irrigation_get_config()->scheduleCount == 2);
    puts("Row A firmware host tests passed: 1-24 slots, validation, daily repeat and interlocks.");
    return 0;
}
