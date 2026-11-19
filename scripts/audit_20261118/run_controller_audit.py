"""Read-only host audit of the supplied STM32 commit. No device or broker access."""
from pathlib import Path
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[2]
FW = ROOT.parent / 'IOT_HVNN_OTA_fix_94a7292' / 'firmware_stm32'
HOST = ROOT / 'firmware_stm32/tests/host'
with tempfile.TemporaryDirectory(prefix='irrigation-audit-') as td:
    temp = Path(td)
    stubs = (HOST / 'hardware_stubs.h').read_text()
    stubs = stubs.replace('if (n) *b = 0;', 'snprintf(b, n, "2026-11-18T06:00:00+07:00");', 1)
    stubs = stubs.replace('if (n) *b = 0;', 'snprintf(b, n, "06:00:00");', 1)
    stubs = '#include <stdio.h>\n' + stubs + '''
extern unsigned char audit_flash[131072];
#define IRRIGATION_FLASH_BASE_ADDR ((uintptr_t)audit_flash)
static inline uint32_t HAL_GetTick(void) { return 0; }
typedef struct { unsigned TypeErase, VoltageRange, Sector, NbSectors; } FLASH_EraseInitTypeDef;
#define FLASH_TYPEERASE_SECTORS 0
#define FLASH_VOLTAGE_RANGE_3 0
#define FLASH_SECTOR_5 5
#define FLASH_TYPEPROGRAM_WORD 0
#define HAL_OK 0
#define __HAL_FLASH_CLEAR_FLAG(x) ((void)0)
static inline int HAL_FLASH_Unlock(void) { return 0; }
static inline int HAL_FLASH_Lock(void) { return 0; }
static inline int HAL_FLASHEx_Erase(FLASH_EraseInitTypeDef *x, uint32_t *e) { (void)x; (void)e; return -1; }
static inline int HAL_FLASH_Program(unsigned t, uintptr_t a, uint32_t v) { (void)t; (void)a; (void)v; return -1; }
'''
    (temp / 'audit_stubs.h').write_text(stubs)
    (temp / 'audit.c').write_text(r'''
#include "irrigation_ctrl.c"
unsigned char audit_flash[131072];
RTC_TimeTypeDef test_time = { .Hours=6 };
RTC_DateTypeDef test_date = { .Year=26, .Month=11, .Date=18 };
static unsigned now_ms, pump_stop_ms, valve_close_ms, terminal_events, start_count;
static void event(const irrigation_event_info_t *ev) {
    if (strcmp(ev->type,"auto_start")==0) { start_count++; printf("auto_start row=%u time=%u\n",ev->row,now_ms); }
    if (ev->has_liters) {
        terminal_events++;
        printf("completion_event time=%u type=%s liters=%.4f\n", now_ms, ev->type, ev->liters);
    }
}
static void step(unsigned dt) {
    const float soil[4] = {70,70,70,70};
    bool pump=s_system.pump, valve=s_system.rows[0].valve;
    now_ms += dt;
    irrigation_step_physics(dt, soil, 25,70);
    if (pump && !s_system.pump) pump_stop_ms=now_ms;
    if (valve && !s_system.rows[0].valve) valve_close_ms=now_ms;
}
int main(int argc, char **argv) {
    memset(audit_flash,255,sizeof(audit_flash));
    irrigation_init();
    irrigation_set_event_callback(event);
    printf("invalid_slice_controller_accepted=%u invalid_volume_controller_accepted=%u\n",irrigation_handle_config("{\"autoSliceSeconds\":1}"),irrigation_handle_config("{\"targetL\":[-1,2,2]}"));
    if (argc>1 && strcmp(argv[1],"fairness")==0) {
        const float dry[4]={20,20,20,20};
        irrigation_handle_config("{\"autoSliceSeconds\":60,\"row1Mode\":\"duration\",\"row1DurationSec\":600,\"targetL\":[100,100,100]}");
        irrigation_set_control_mode("auto");
        for(int i=0;i<2000;i++) {
            now_ms+=100;
            irrigation_step_physics(100,dry,25,70);
            unsigned open=irrigation_get_open_valves_count(s_system.rows[0].valve,s_system.rows[1].valve,s_system.rows[2].valve);
            if(open>1 || (s_system.pump && open!=1)) return 3;
        }
        printf("fairness starts=%u A_active=%llu B_active=%llu C_active=%llu all_pending=%u\n",start_count,(unsigned long long)s_jobs[0].active_ms,(unsigned long long)s_jobs[1].active_ms,(unsigned long long)s_jobs[2].active_ms,s_jobs[0].pending&&s_jobs[1].pending&&s_jobs[2].pending);
        irrigation_set_control_mode("auto");
        printf("repeat_auto pending=%u,%u,%u pump=%u\n",s_jobs[0].pending,s_jobs[1].pending,s_jobs[2].pending,s_system.pump);
        return 0;
    }
    if (!irrigation_handle_config("{\"row1Mode\":\"duration\",\"row1DurationSec\":1}")) return 2;
    irrigation_set_control_mode("auto");
    if(argc>1 && strcmp(argv[1],"delayed")==0) { for(int i=0;i<5;i++) step(100); step(1000); }
    else { for (int i=0;i<30;i++) step(100); }
    printf("completion_count=%u pump_stop=%u valve_close=%u wait=%u required=%u\n", terminal_events,pump_stop_ms,valve_close_ms,valve_close_ms-pump_stop_ms,AUTO_PUMP_STOP_WAIT_MS);
    char small[1024],large[4096];
    const float soil[4]={70,70,70,70};
    unsigned n=irrigation_build_telemetry_json(small,sizeof(small),soil,25,70,-67);
    unsigned full=irrigation_build_telemetry_json(large,sizeof(large),soil,25,70,-67);
    printf("default_telemetry small_return=%u full_bytes=%u\n",n,full);
    s_system.seq=4294967294UL;
    s_config.configVersion=4294967295UL;
    for(int i=0;i<3;i++){s_row_daily_l[i]=123.4567;s_job_cycle_l[i]=12.3456;s_jobs[i].active_ms=3600000ULL;}
    n=irrigation_build_telemetry_json(small,sizeof(small),soil,25,70,-100);
    full=irrigation_build_telemetry_json(large,sizeof(large),soil,25,70,-100);
    printf("large_counters_telemetry small_return=%u full_bytes=%u\n",n,full);
    return 0;
}
''')
    binary = temp / 'audit.exe'
    subprocess.run(['rtk','gcc','-std=c11','-Wall','-Wextra','-Wno-format',
                    '-include',str(temp/'audit_stubs.h'),'-I',str(HOST),
                    '-I',str(FW/'Core/Inc'),'-I',str(FW/'Core/Src'),
                    str(temp/'audit.c'),'-lm','-o',str(binary)],check=True)
    subprocess.run(['rtk',str(binary)],check=True)
    subprocess.run(['rtk',str(binary),'delayed'],check=True)
    subprocess.run(['rtk',str(binary),'fairness'],check=True)
