import type { AlertItem, IrrigationEvent, TelemetrySample } from "../types";

/** Tính VPD (Vapor Pressure Deficit, kPa) từ nhiệt độ (°C) và độ ẩm không khí (%) */
export function calcVpdKpa(tempC: number, rhPct: number): number {
  const es = 0.6108 * Math.exp((17.27 * tempC) / (tempC + 237.3));
  const ea = es * (rhPct / 100);
  return Math.max(0, Number((es - ea).toFixed(2)));
}

/** Tạo chuỗi 24 điểm mẫu cho chế độ Demo để biểu đồ hoạt động ngay khi mở app */
export function createDemoHistory(): TelemetrySample[] {
  const now = Date.now();
  return Array.from({ length: 24 }, (_, idx) => {
    const hoursAgo = 23 - idx;
    const t = new Date(now - hoursAgo * 3600_000);
    const hour = t.getHours();
    const temp = Number((25.5 + Math.sin(((hour - 6) * Math.PI) / 12) * 5.2).toFixed(1));
    const rh = Number((74 - Math.sin(((hour - 6) * Math.PI) / 12) * 16).toFixed(1));

    const s1 = Number((43 + Math.cos(idx / 3) * 6).toFixed(1));
    const s2 = Number((45 + Math.cos(idx / 3 + 0.4) * 5).toFixed(1));
    const s3 = Number((47 + Math.sin(idx / 4) * 5).toFixed(1));
    const s4 = Number((49 + Math.sin(idx / 4 + 0.3) * 4).toFixed(1));

    const prog = (idx + 1) / 24;
    return {
      id: idx + 1,
      device_id: "stm32_01",
      seq: 100 + idx,
      recorded_at: t.toISOString(),
      soil_pct: [s1, s2, s3, s4],
      temp_c: temp,
      rh_pct: rh,
      vpd_kpa: calcVpdKpa(temp, rh),
      rows: [
        { id: 1, valve: false, daily_l: Number((4.8 * prog).toFixed(2)), flow_lpm: 0 },
        { id: 2, valve: false, daily_l: Number((3.4 * prog).toFixed(2)), flow_lpm: 0 },
        { id: 3, valve: false, daily_l: Number((3.9 * prog).toFixed(2)), flow_lpm: 0 },
      ],
      tank_ok: true,
      pump_on: false,
      control_mode: "manual",
      rssi_dbm: -67,
      rtc_time: t.toLocaleTimeString("vi-VN", { hour12: false }),
    };
  });
}

export function createDemoEvents(): IrrigationEvent[] {
  const now = Date.now();
  return [
    {
      id: 4,
      recorded_at: new Date(now - 25 * 60_000).toISOString(),
      row: 3,
      type: "soil_high",
      liters: 1.85,
      reason: "VPD 1.54 kPa -> bù ẩm xong",
    },
    {
      id: 3,
      recorded_at: new Date(now - 95 * 60_000).toISOString(),
      row: 2,
      type: "target_volume",
      liters: 1.7,
      reason: "Độ ẩm TB < 35%",
    },
    {
      id: 2,
      recorded_at: new Date(now - 310 * 60_000).toISOString(),
      row: 1,
      type: "target_volume",
      liters: 2.4,
      reason: "Lịch hẹn 06:00",
    },
    {
      id: 1,
      recorded_at: new Date(now - 315 * 60_000).toISOString(),
      row: 1,
      type: "auto_start",
      liters: 0,
      reason: "RTC DS3231 kích hoạt",
    },
  ];
}

export function createDemoAlerts(): AlertItem[] {
  return [];
}

/** Xuất lịch sử dữ liệu cảm biến & lượng nước 3 hàng ra CSV (UTF-8 BOM cho Excel) */
export function exportTelemetryCsv(samples: TelemetrySample[], deviceId: string): void {
  const headers = [
    "Thoi_gian",
    "Thiet_bi",
    "HangA_Nuoc_L",
    "HangB_Nuoc_L",
    "HangC_Nuoc_L",
    "Tong_Nuoc_L",
    "Nhiet_do_C",
    "Do_am_KK_pct",
    "VPD_kPa",
    "Dat_B1_pct",
    "Dat_B3_pct",
    "Dat_C1_pct",
    "Dat_C3_pct",
    "Bon_nuoc",
    "Bom_12V",
  ];

  const lines = samples.map((s) => {
    const r1 = s.rows[0]?.daily_l ?? 0;
    const r2 = s.rows[1]?.daily_l ?? 0;
    const r3 = s.rows[2]?.daily_l ?? 0;
    const total = (r1 + r2 + r3).toFixed(2);
    return [
      new Date(s.recorded_at).toLocaleString("vi-VN"),
      s.device_id || deviceId,
      r1.toFixed(2),
      r2.toFixed(2),
      r3.toFixed(2),
      total,
      s.temp_c ?? "",
      s.rh_pct ?? "",
      s.vpd_kpa ?? "",
      s.soil_pct[0] ?? "",
      s.soil_pct[1] ?? "",
      s.soil_pct[2] ?? "",
      s.soil_pct[3] ?? "",
      s.tank_ok === null ? "Cho" : s.tank_ok ? "OK" : "Can",
      s.pump_on ? "ON" : "OFF",
    ]
      .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
      .join(",");
  });

  const csv = "\uFEFF" + [headers.join(","), ...lines].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `tuoi_ca_chua_${deviceId}_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
