export type AppMode = "demo" | "live";
export type ControlMode = "auto" | "manual";
export type TabId = "overview" | "logs" | "config" | "guide" | "firmware";
export type DeviceStatus = "online" | "offline" | "waiting";
export type Row1StopMode = "volume" | "duration";
export type RowMode = "idle" | "manual" | "auto" | "soaking" | "fault_locked";
export type CommandAction = "start" | "stop" | "pump_on" | "pump_off" | "estop" | "clear_fault" | "sync_rtc" | "set_mode" | "reset_water";

export interface RowTelemetry {
  id: 1 | 2 | 3;
  valve: boolean;
  daily_l: number;
  flow_lpm?: number | null;
  mode?: RowMode;
}

export interface DailyWaterDay {
  date: string; // YYYY-MM-DD
  row_a_l: number;
  row_b_l: number;
  row_c_l: number;
  total_l: number;
  samples: number;
  reset_detected?: boolean;
}

export interface DailyWaterResponse {
  device_id: string;
  days_requested: number;
  timezone?: string;
  days: DailyWaterDay[];
  summary: {
    total_a_l: number;
    total_b_l: number;
    total_c_l: number;
    total_l: number;
    days_with_data: number;
  };
}

export interface TelemetrySample {
  id?: string | number;
  device_id: string;
  seq?: number;
  recorded_at: string;
  received_at?: string;
  /** 4 cảm biến độ ẩm đất (%): [H2-Chậu1, H2-Chậu3, H3-Chậu1, H3-Chậu3] */
  soil_pct: [number | null, number | null, number | null, number | null];
  temp_c: number | null;
  rh_pct: number | null;
  vpd_kpa: number | null;
  rows: [RowTelemetry, RowTelemetry, RowTelemetry];
  tank_ok: boolean | null;
  pump_on: boolean;
  control_mode?: ControlMode;
  rssi_dbm?: number | null;
  rtc_time?: string | null;
}

export interface IrrigationEvent {
  id: string | number;
  recorded_at: string;
  row: number; // 0 = hệ thống chung, 1..3 = hàng
  type: string;
  liters: number | null;
  reason?: string;
  performer_name?: string | null;
}

export interface MqttMessageLog {
  id: number;
  topic: string;
  payload: string;
  payload_bytes: number;
  truncated: boolean;
  qos: number;
  retained: boolean;
  received_at: string;
}

export interface AlertItem {
  id: string | number;
  device_id: string;
  type: string;
  message: string;
  timestamp: string;
  active?: boolean;
}

export interface CommandRecord {
  id: string | number;
  device_id: string;
  performer_id?: string | null;
  performer_name?: string | null;
  action: CommandAction | string;
  row?: number | null;
  params?: Record<string, unknown> | string | null;
  status: "pending" | "published" | "acked" | "failed" | "expired" | string;
  created_at: string;
  executed_at?: string | null;
}

export interface UserHistoryRecord {
  id: string | number;
  device_id?: string | null;
  performer_id?: string | null;
  performer_name?: string | null;
  event_type: string;
  description: string;
  timestamp: string;
}

export interface DeviceInfo {
  id: string;
  name: string;
  status: "online" | "offline" | string;
  last_seen_at?: string | null;
}

export interface SystemConfig {
  /** Hàng 1: lịch tưới theo giờ/phút, chế độ dừng (theo thể tích hoặc theo N giây) */
  scheduleHour: number[];
  scheduleMinute: number[];
  row1Mode: Row1StopMode;
  row1DurationSec: number;
  /** Thể tích mục tiêu/tối đa cho 3 hàng (Lít) */
  targetL: [number, number, number];
  /** Thời gian mở van tối đa an toàn cho 3 hàng (giây) */
  maxSeconds: [number, number, number];
  /** Hàng 2 & Hàng 3: ngưỡng bật/ngắt độ ẩm đất (%) */
  low: [number, number];
  high: [number, number];
  /** Hàng 2 & Hàng 3: khoảng nghỉ tối thiểu giữa 2 lần tưới (giây) */
  soakSeconds: [number, number];
  /** Hàng 3: hiệu chỉnh theo vi khí hậu (VPD) */
  vpdHot: number;
  vpdThresholdBoost: number;
  vpdVolumeBoost: number;
  /** Hiệu chuẩn ADC 12-bit (0-4095) cho 4 cảm biến độ ẩm đất [H2C1, H2C3, H3C1, H3C3] */
  soilDry: [number, number, number, number];
  soilWet: [number, number, number, number];
  /** Cực tính phao bồn nước: true = mức LOW khi bồn cạn */
  floatLowLevel: boolean;
  /** Hiệu chuẩn cảm biến lưu lượng YF-S201 (số xung / Lít) cho 3 hàng */
  flowCalPulsesPerL: [number, number, number];
  /** Định mức lưu lượng đo được tại từng đầu nhỏ giọt của 12 chậu (Lít/giờ - L/h) */
  potDripRateLph: Record<string, number>;
  /** Độ trễ kiểm tra mất dòng chảy khi van mở (giây) để tránh báo giả lúc bơm mới mồi */
  noFlowDelaySec: number;
}

export const DEFAULT_CONFIG: SystemConfig = {
  scheduleHour: [6, 17],
  scheduleMinute: [0, 0],
  row1Mode: "volume",
  row1DurationSec: 45,
  targetL: [2.0, 2.0, 2.0],
  maxSeconds: [900, 900, 900],
  low: [35, 38],
  high: [55, 58],
  soakSeconds: [1800, 1800],
  vpdHot: 1.2,
  vpdThresholdBoost: 8,
  vpdVolumeBoost: 0.35,
  soilDry: [3100, 3100, 3100, 3100],
  soilWet: [1250, 1250, 1250, 1250],
  floatLowLevel: true,
  flowCalPulsesPerL: [450, 450, 450],
  potDripRateLph: {
    "A-1": 2, "A-2": 2, "A-3": 2, "A-4": 2,
    "B-1": 2, "B-2": 2, "B-3": 2, "B-4": 2,
    "C-1": 2, "C-2": 2, "C-3": 2, "C-4": 2,
  },
  noFlowDelaySec: 5,
};

export interface EventMeta {
  label: string;
  level: "info" | "warning" | "critical";
  hint: string;
}

export const EVENT_META: Record<string, EventMeta> = {
  auto_start: {
    label: "Bắt đầu tưới tự động",
    level: "info",
    hint: "STM32 kích hoạt van theo lịch hoặc ngưỡng độ ẩm.",
  },
  manual_start: {
    label: "Mở van thủ công từ xa",
    level: "info",
    hint: "Người vận hành gửi lệnh mở van qua Webapp.",
  },
  manual_stop: {
    label: "Đóng van thủ công",
    level: "info",
    hint: "Người vận hành đã đóng van từ xa.",
  },
  auto_stop: {
    label: "Kết thúc tưới tự động",
    level: "info",
    hint: "Hệ thống tự dừng theo điều kiện tưới đã cài đặt.",
  },
  cycle_cancelled: {
    label: "Đợt tưới bị hủy",
    level: "info",
    hint: "Đợt tưới kết thúc do trạng thái khóa/hủy của thiết bị.",
  },
  pump_on: {
    label: "Bật bơm thủ công",
    level: "info",
    hint: "Người vận hành đã kích hoạt bơm 12V từ sơ đồ.",
  },
  pump_off: {
    label: "Tắt bơm thủ công",
    level: "info",
    hint: "Người vận hành đã ngắt bơm 12V từ sơ đồ.",
  },
  reset_water: {
    label: "Đặt lại lượng nước (Reset)",
    level: "info",
    hint: "Bộ đếm lượng nước tưới hôm nay đã được đặt lại về 0 Lít.",
  },
  target_volume: {
    label: "Đạt đủ lượng nước đặt",
    level: "info",
    hint: "Cảm biến lưu lượng YF-S201 đã đếm đủ thể tích cài đặt.",
  },
  soil_high: {
    label: "Đạt ngưỡng độ ẩm đất trên",
    level: "info",
    hint: "Độ ẩm trung bình vượt ngưỡng High, đã khóa van.",
  },
  max_time: {
    label: "Vượt thời gian mở van tối đa",
    level: "warning",
    hint: "Tự ngắt an toàn chống ngập khi quá giới hạn thời gian.",
  },
  ERROR_NO_FLOW: {
    label: "Van mở nhưng không có lưu lượng",
    level: "critical",
    hint: "Kiểm tra bơm 12V, lưới lọc đầu hút, hết nước hoặc nghẹt ống PE16.",
  },
  ERROR_VALVE_LEAK: {
    label: "Van đóng nhưng vẫn có lưu lượng",
    level: "warning",
    hint: "Nghi rò van điện từ (kẹt cặn). Kiểm tra màng van vật lý.",
  },
  tank_empty: {
    label: "Bồn nước cạn",
    level: "critical",
    hint: "Công tắc phao báo cạn, STM32 đã khóa bơm & van chống chạy khô.",
  },
  sensor_fault: {
    label: "Cảm biến đọc giá trị bất thường",
    level: "warning",
    hint: "Kiểm tra dây tín hiệu ADC / SHT31 hoặc hiệu chuẩn lại cảm biến.",
  },
  fault_cleared: {
    label: "Đã xóa cờ lỗi",
    level: "info",
    hint: "STM32 đã reset trạng thái lỗi sau khi người dùng xác nhận.",
  },
  sync_rtc: {
    label: "Đồng bộ giờ DS3231",
    level: "info",
    hint: "Đã đồng bộ thời gian thực trên module DS3231 cho lịch tưới Hàng A.",
  },
  mode_auto: {
    label: "Chuyển chế độ AUTO",
    level: "info",
    hint: "STM32 tự động đóng/mở van và chạy bơm đồng bộ theo lịch, độ ẩm đất và VPD.",
  },
  mode_manual: {
    label: "Chuyển chế độ THỦ CÔNG",
    level: "info",
    hint: "Người vận hành mở van trước rồi bấm bật bơm từ xa qua Webapp.",
  },
};

export type UserRole = "admin" | "user" | "guest";

export function normalizeRole(role?: string | null): UserRole {
  const val = (role || "").trim().toLowerCase();
  if (val === "admin") return "admin";
  if (val === "user" || val === "operator") return "user";
  return "guest";
}

export const ROLE_META: Record<
  UserRole,
  { label: string; shortLabel: string; badgeCls: string; description: string }
> = {
  admin: {
    label: "Quản trị (Admin)",
    shortLabel: "Admin",
    badgeCls: "bg-purple-100 text-purple-800 border-purple-200",
    description: "Toàn quyền: Điều khiển tưới, cài đặt thông số STM32 và quản lý tài khoản.",
  },
  user: {
    label: "Vận hành (User)",
    shortLabel: "User",
    badgeCls: "bg-sky-100 text-sky-800 border-sky-200",
    description: "Điều khiển van, bơm, AUTO/THỦ CÔNG, E-STOP, xóa lỗi & đồng bộ RTC; chỉ xem cài đặt STM32.",
  },
  guest: {
    label: "Khách (Guest)",
    shortLabel: "Guest",
    badgeCls: "bg-slate-100 text-slate-700 border-slate-300",
    description: "Chỉ xem màn hình giám sát (sơ đồ thủy lực, cảm biến 12 chậu, biểu đồ và thời tiết).",
  },
};

export interface AuthSession {
  token: string;
  username: string;
  role: UserRole;
}

export interface UserAccount {
  id: string;
  username: string;
  name: string;
  role: UserRole;
  created_at: string;
}

export type SelectedSensor =
  | { kind: "soil"; index: 0 | 1 | 2 | 3; row: 2 | 3; pot: 1 | 3 }
  | { kind: "flow"; row: 1 | 2 | 3 }
  | { kind: "drip"; row: 1 | 2 | 3; pot: 1 | 2 | 3 | 4; potCode: string }
  | { kind: "sht31" };

export const ROW_LETTER: Record<1 | 2 | 3, "A" | "B" | "C"> = {
  1: "A",
  2: "B",
  3: "C",
};

export function formatRowName(row: number): string {
  if (row === 1) return "Hàng A";
  if (row === 2) return "Hàng B";
  if (row === 3) return "Hàng C";
  return `Hàng ${row}`;
}

export function formatPotName(row: 1 | 2 | 3, pot: 1 | 2 | 3 | 4): string {
  return `${ROW_LETTER[row]}-${pot}`;
}

export interface WeatherLocation {
  name: string;
  region?: string;
  lat: number;
  lon: number;
  isGps?: boolean;
}

export interface DailyWeatherItem {
  date: string; // YYYY-MM-DD
  weatherCode: number;
  tempMax: number;
  tempMin: number;
  precipitationSum: number;
  precipitationProbMax: number;
  sunrise?: string;
  sunset?: string;
}

export interface WeatherData {
  location: WeatherLocation;
  fetchedAt: string;
  timezone?: string;
  current: {
    temperature: number;
    apparentTemperature: number;
    humidity: number;
    windSpeed: number;
    precipitation: number;
    rain: number;
    weatherCode: number;
    isDay: boolean;
  };
  daily: DailyWeatherItem[];
}
