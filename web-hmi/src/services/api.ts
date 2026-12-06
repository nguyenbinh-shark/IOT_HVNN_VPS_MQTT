import type {
  AlertItem,
  AuthSession,
  CommandAction,
  CommandRecord,
  ControlMode,
  DailyWaterResponse,
  DeviceInfo,
  IrrigationEvent,
  MqttMessageLog,
  RowMode,
  RowTelemetry,
  SystemConfig,
  TelemetrySample,
  UserAccount,
  UserRole,
} from "../types";
import { normalizeRole } from "../types";

/**
 * Chuẩn hóa dữ liệu telemetry từ nhiều biến thể backend (REST / WebSocket):
 * Hỗ trợ cả JSON phẳng ({ soil_pct, rows, temp_c, rh_pct, ... })
 * lẫn dạng lưu DB chuỗi JSON ({ soil_json, rows_json, temperature_c, tank_ok: 0|1 }).
 */
export function normalizeTelemetry(raw: Record<string, unknown>, fallbackDeviceId = "stm32_01"): TelemetrySample {
  const parseArr = <T>(val: unknown, fallback: T): T => {
    if (Array.isArray(val)) return val as T;
    if (typeof val === "string") {
      try {
        return JSON.parse(val) as T;
      } catch {
        return fallback;
      }
    }
    return fallback;
  };

  const rawSoil = parseArr<(number | null)[]>(raw.soil_pct ?? raw.soil_json, [null, null, null, null]);
  const soil_pct: [number | null, number | null, number | null, number | null] = [
    typeof rawSoil[0] === "number" ? rawSoil[0] : null,
    typeof rawSoil[1] === "number" ? rawSoil[1] : null,
    typeof rawSoil[2] === "number" ? rawSoil[2] : null,
    typeof rawSoil[3] === "number" ? rawSoil[3] : null,
  ];

  const defaultRows: [RowTelemetry, RowTelemetry, RowTelemetry] = [
    { id: 1, valve: false, daily_l: 0 },
    { id: 2, valve: false, daily_l: 0 },
    { id: 3, valve: false, daily_l: 0 },
  ];
  const rawRows = parseArr<Partial<RowTelemetry>[]>(raw.rows ?? raw.rows_json, []);
  const rows: [RowTelemetry, RowTelemetry, RowTelemetry] = [1, 2, 3].map((id, idx) => {
    const found = rawRows.find((r) => r.id === id) ?? rawRows[idx];
    return {
      id: id as 1 | 2 | 3,
      valve: Boolean(found?.valve),
      daily_l: typeof found?.daily_l === "number" ? found.daily_l : 0,
      flow_lpm: typeof found?.flow_lpm === "number" ? found.flow_lpm : null,
      mode: typeof found?.mode === "string" ? (found.mode as RowMode) : undefined,
    };
  }) as [RowTelemetry, RowTelemetry, RowTelemetry];

  const tankRaw = raw.tank_ok;
  const tank_ok =
    tankRaw === null || tankRaw === undefined
      ? null
      : tankRaw === true || tankRaw === 1 || tankRaw === "1" || tankRaw === "true";

  const pumpRaw = raw.pump_on;
  const pump_on = pumpRaw === true || pumpRaw === 1 || pumpRaw === "1" || pumpRaw === "true";
  const modeRaw = String(raw.control_mode ?? "manual").toLowerCase();
  const control_mode: ControlMode = modeRaw === "auto" ? "auto" : "manual";

  const tempVal = raw.temp_c ?? raw.temperature_c ?? raw.temperature;
  const rhVal = raw.rh_pct ?? raw.humidity;
  const vpdVal = raw.vpd_kpa ?? raw.vpd;

  return {
    id: raw.id as string | number | undefined,
    device_id: String(raw.device_id ?? fallbackDeviceId),
    seq: typeof raw.seq === "number" ? raw.seq : undefined,
    recorded_at: String(raw.recorded_at ?? raw.timestamp ?? new Date().toISOString()),
    received_at: raw.received_at ? String(raw.received_at) : undefined,
    soil_pct,
    temp_c: typeof tempVal === "number" ? tempVal : null,
    rh_pct: typeof rhVal === "number" ? rhVal : null,
    vpd_kpa: typeof vpdVal === "number" ? vpdVal : null,
    rows,
    tank_ok,
    pump_on,
    control_mode,
    rssi_dbm: typeof raw.rssi_dbm === "number" ? raw.rssi_dbm : null,
    rtc_time: typeof raw.rtc_time === "string" && raw.rtc_time ? raw.rtc_time : null,
  };
}

export type FirmwareImage = { id: string; filename: string; size: number; sha256: string };
export type FirmwareResetTarget = "esp32" | "stm32" | "ec600n";
export type FirmwareStatus = {
  device_id: string; configured: boolean; mqtt_connected: boolean;
  last_seen: number | null; stm32_link: string; detail: string; probe_ready: boolean;
  operation: { state: string; detail: string; filename?: string; phase?: string; started_at?: number; last_progress_at?: number } | null;
  logs: { time: number; message: string }[];
  programmer: {
    device_id?: string; ip?: string; firmware?: string; boot_reason?: number;
    uptime_s?: number; rssi?: number; busy?: boolean;
    mqtt_state: "online" | "offline" | "recent" | "unknown";
    last_seen_age_s: number | null; heartbeat_supported: boolean; timeout_s: number;
  };
  reset: { target?: FirmwareResetTarget; state: string; detail: string; requested_at: number } | null;
};

export class BackendApi {
  constructor(
    private baseUrl: string,
    private token = "",
    private onUnauthorized?: (failedToken: string) => void
  ) {}

  private cleanBase(): string {
    return this.baseUrl.trim().replace(/\/+$/, "");
  }

  getFirmwareStatus(): Promise<FirmwareStatus> {
    return this.request("firmware/status", { cache: "no-store" });
  }

  uploadFirmware(file: File): Promise<FirmwareImage> {
    const body = new FormData();
    body.append("file", file);
    return this.request("firmware/upload", { method: "POST", body });
  }

  checkFirmwareTarget(deviceId: string): Promise<unknown> {
    return this.request("firmware/check", { method: "POST", body: JSON.stringify({ device_id: deviceId }) });
  }

  resetEsp32(deviceId: string): Promise<NonNullable<FirmwareStatus["reset"]>> {
    return this.resetFirmwareDevice(deviceId, "esp32");
  }

  resetFirmwareDevice(deviceId: string, target: FirmwareResetTarget): Promise<NonNullable<FirmwareStatus["reset"]>> {
    return this.request(`firmware/reset-${target}`, { method: "POST", body: JSON.stringify({ device_id: deviceId, confirm_restart: true }) });
  }

  flashFirmware(deviceId: string, imageId: string): Promise<NonNullable<FirmwareStatus["operation"]>> {
    return this.request("firmware/flash", { method: "POST", body: JSON.stringify({ device_id: deviceId, image_id: imageId, confirm_target_and_stopped: true }) });
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const base = this.cleanBase();
    if (!base) throw new Error("Chưa cấu hình URL Backend");

    const usedToken = this.token;
    const normalizedPath = path.replace(/^\/+/, "").split("?")[0];

    const headers = new Headers(init?.headers);
    if (usedToken && !headers.has("Authorization")) {
      headers.set("Authorization", `Bearer ${usedToken}`);
    }
    if (init?.body && typeof init.body === "string" && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }

    const res = await fetch(`${base}/${path.replace(/^\/+/, "")}`, {
      ...init,
      headers,
    });
    const text = await res.text();
    let json = {} as T & { detail?: string; error?: string };
    if (text) {
      try {
        json = JSON.parse(text) as T & { detail?: string; error?: string };
      } catch {
        if (res.ok) throw new Error("Phản hồi từ Backend không phải JSON hợp lệ.");
      }
    }

    if (!res.ok) {
      if (res.status === 401 && usedToken && normalizedPath !== "login") {
        this.onUnauthorized?.(usedToken);
      }
      const msg =
        (json as { detail?: string; error?: string }).detail ||
        (json as { error?: string }).error ||
        `HTTP ${res.status}`;
      throw new Error(msg);
    }
    return json;
  }

  /** GET /users/me -> kiểm tra token hiện tại và đồng bộ tên/bậc tài khoản */
  async getMe(): Promise<{ username: string; name: string; role: UserRole } | null> {
    const data = await this.request<Record<string, unknown>>("users/me", { cache: "no-store" });
    if (!data || Array.isArray(data) || typeof data !== "object" || typeof data.role !== "string") {
      return null;
    }
    const username = typeof data.username === "string" ? data.username : "";
    const name = typeof data.name === "string" ? data.name : username;
    if (!username && !name) return null;
    return { username, name, role: normalizeRole(data.role) };
  }

  /** GET /health -> { status, mqtt_connected } */
  async getHealth(): Promise<{ ok: boolean; mqtt_connected: boolean }> {
    const res = await this.request<{ status?: string; mqtt?: string; mqtt_connected?: boolean }>("health");
    return {
      ok: res.status === "healthy" || res.status === "ok",
      mqtt_connected: res.mqtt_connected ?? res.mqtt === "connected",
    };
  }

  /** POST /login (OAuth2 form-urlencoded hoặc JSON tùy backend, mặc định chuẩn FastAPI OAuth2) */
  async login(emailOrUsername: string, password: string): Promise<AuthSession> {
    const form = new URLSearchParams();
    form.append("username", emailOrUsername.trim());
    form.append("password", password);

    const data = await this.request<{ access_token: string; username?: string; role?: string }>("login", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
    });
    return {
      token: data.access_token,
      username: data.username || emailOrUsername.trim(),
      role: normalizeRole(data.role),
    };
  }

  /** POST /register -> tạo tài khoản mới (mặc định bậc Guest) */
  async register(username: string, name: string, password: string): Promise<UserAccount> {
    const cleanUser = username.trim();
    const data = await this.request<UserAccount>("register", {
      method: "POST",
      body: JSON.stringify({ username: cleanUser, name: name.trim() || cleanUser, password }),
    });
    return { ...data, role: normalizeRole(data.role) };
  }

  /** GET /users -> danh sách tài khoản (chỉ Admin) */
  async getUsers(): Promise<UserAccount[]> {
    const data = await this.request<UserAccount[]>("users");
    return (Array.isArray(data) ? data : []).map((u) => ({ ...u, role: normalizeRole(u.role) }));
  }

  /** POST /users -> Admin tạo tài khoản theo bậc admin/user/guest */
  async createUser(payload: {
    username: string;
    name: string;
    password: string;
    role: UserRole;
  }): Promise<UserAccount> {
    const data = await this.request<UserAccount>("users", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return { ...data, role: normalizeRole(data.role) };
  }

  /** PATCH /users/{id} -> Admin cập nhật bậc / tên / mật khẩu */
  async updateUser(
    userId: string,
    payload: { role?: UserRole; name?: string; password?: string }
  ): Promise<UserAccount> {
    const data = await this.request<UserAccount>(`users/${encodeURIComponent(userId)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    return { ...data, role: normalizeRole(data.role) };
  }

  /** DELETE /users/{id} -> Admin xóa tài khoản */
  async deleteUser(userId: string): Promise<void> {
    await this.request(`users/${encodeURIComponent(userId)}`, { method: "DELETE" });
  }

  /** GET /devices -> danh sách thiết bị */
  async getDevices(): Promise<DeviceInfo[]> {
    const data = await this.request<DeviceInfo[] | { devices: DeviceInfo[] }>("devices");
    return Array.isArray(data) ? data : data.devices ?? [];
  }

  /** PATCH /devices/{id} -> Admin đổi tên hiển thị; mã MQTT không thay đổi. */
  async updateDeviceName(deviceId: string, name: string): Promise<DeviceInfo> {
    return this.request<DeviceInfo>(`devices/${encodeURIComponent(deviceId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
  }

  /** DELETE /devices/{id} -> Xóa thiết bị và toàn bộ bản ghi liên quan */
  async deleteDevice(deviceId: string): Promise<{ message: string; deleted_id: string }> {
    return this.request<{ message: string; deleted_id: string }>(`devices/${encodeURIComponent(deviceId)}`, {
      method: "DELETE",
    });
  }

  /** GET /devices/{id}/latest -> bản tin mới nhất + trạng thái thiết bị */
  async getLatest(deviceId: string): Promise<{ status: string; mqtt_connected?: boolean; telemetry: TelemetrySample | null }> {
    const data = await this.request<{
      device_status?: string;
      status?: string;
      mqtt_connected?: boolean;
      telemetry?: Record<string, unknown> | null;
    }>(`devices/${encodeURIComponent(deviceId)}/latest`);
    return {
      status: data.device_status ?? data.status ?? "unknown",
      mqtt_connected: data.mqtt_connected,
      telemetry: data.telemetry ? normalizeTelemetry(data.telemetry, deviceId) : null,
    };
  }

  /** GET /devices/{id}/history?limit=120&hours=1 -> chuỗi dữ liệu vẽ biểu đồ */
  async getHistory(deviceId: string, limit = 120, hours?: number): Promise<TelemetrySample[]> {
    const params = new URLSearchParams();
    if (limit) params.set("limit", String(limit));
    if (hours && hours > 0) params.set("hours", String(hours));
    const data = await this.request<{ samples?: Record<string, unknown>[] } | Record<string, unknown>[]>(
      `devices/${encodeURIComponent(deviceId)}/history?${params.toString()}`
    );
    const list = Array.isArray(data) ? data : data.samples ?? [];
    return list.map((item) => normalizeTelemetry(item, deviceId));
  }

  /** GET /devices/{id}/daily-water?days=7 -> tổng hợp lượng nước theo ngày cho 3 hàng */
  async getDailyWater(deviceId: string, days = 7): Promise<DailyWaterResponse> {
    return this.request<DailyWaterResponse>(
      `devices/${encodeURIComponent(deviceId)}/daily-water?days=${encodeURIComponent(String(days))}`
    );
  }

  /** GET /devices/{id}/events?limit=50 -> nhật ký tưới & sự kiện */
  async getEvents(deviceId: string, limit = 50): Promise<IrrigationEvent[]> {
    const data = await this.request<{ events?: IrrigationEvent[] } | IrrigationEvent[]>(
      `devices/${encodeURIComponent(deviceId)}/events?limit=${limit}`
    );
    return Array.isArray(data) ? data : data.events ?? [];
  }

  /** Admin-only raw messages received from the selected device. */
  async getMqttMessages(deviceId: string, limit = 50): Promise<MqttMessageLog[]> {
    const data = await this.request<{ messages: MqttMessageLog[] }>(
      `devices/${encodeURIComponent(deviceId)}/mqtt-messages?limit=${limit}`
    );
    return data.messages ?? [];
  }

  /** GET /alerts?device_id=... -> danh sách cảnh báo sự cố */
  async getAlerts(deviceId: string, limit = 30): Promise<AlertItem[]> {
    const data = await this.request<{ alerts?: AlertItem[] } | AlertItem[]>(
      `alerts?device_id=${encodeURIComponent(deviceId)}&limit=${limit}`
    );
    return Array.isArray(data) ? data : data.alerts ?? [];
  }

  /** GET /history -> lịch sử đăng nhập, tạo tài khoản và thao tác hệ thống */
  async getUserHistory(limit = 50): Promise<{ id: string | number; performer_name?: string | null; event_type: string; description: string; timestamp: string }[]> {
    const data = await this.request<{ id: string | number; performer_name?: string | null; event_type: string; description: string; timestamp: string }[]>(
      `history?limit=${limit}`
    );
    return Array.isArray(data) ? data : [];
  }

  /** GET /commands?device_id=... -> lịch sử lệnh điều khiển từ xa */
  async getCommands(deviceId: string, limit = 30): Promise<CommandRecord[]> {
    const data = await this.request<{ commands?: (CommandRecord & { params_json?: string })[] } | (CommandRecord & { params_json?: string })[]>(
      `commands?device_id=${encodeURIComponent(deviceId)}&limit=${limit}`
    );
    const list = Array.isArray(data) ? data : data.commands ?? [];
    return list.map((item) => {
      let parsedRow = item.row ?? null;
      if (parsedRow == null && item.params_json) {
        try {
          const parsed = JSON.parse(item.params_json) as { row?: number | null };
          parsedRow = parsed.row ?? null;
        } catch {
          parsedRow = null;
        }
      }
      return { ...item, row: parsedRow };
    });
  }

  /** POST /commands -> phát lệnh tưới/dừng/e-stop/đổi chế độ xuống STM32 qua MQTT */
  async sendCommand(
    deviceId: string,
    action: CommandAction,
    row?: number,
    mode?: ControlMode
  ): Promise<{ status?: string }> {
    return this.request<{ status?: string }>("commands", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        device_id: deviceId,
        action,
        ...(row ? { row } : {}),
        ...(mode ? { mode } : {}),
      }),
    });
  }

  /** GET /config?device_id=... -> đọc cấu hình hiện lưu của thiết bị */
  async getConfig(deviceId: string): Promise<Partial<SystemConfig> | null> {
    const data = await this.request<{ config?: Partial<SystemConfig> | null } | Partial<SystemConfig>>(
      `config?device_id=${encodeURIComponent(deviceId)}`
    );
    if (data && typeof data === "object" && "config" in data) return data.config ?? null;
    return data as Partial<SystemConfig>;
  }

  /** POST /config -> gửi thông số mới xuống STM32 qua MQTT (retain) */
  async saveConfig(deviceId: string, config: SystemConfig): Promise<{ mqtt_published?: boolean }> {
    return this.request<{ mqtt_published?: boolean }>("config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ device_id: deviceId, config }),
    });
  }

  /** GET /backups -> danh sách file sao lưu CSV */
  async getBackups(): Promise<{
    filename: string;
    size_bytes: number;
    size_formatted: string;
    modified_at: string;
    download_url: string;
  }[]> {
    return this.request("backups?t=" + Date.now(), { cache: "no-store" });
  }

  /** POST /backups/generate_today -> tạo file sao lưu cho ngày hôm nay */
  async generateTodayBackup(): Promise<{
    status: string;
    date: string;
    files_created: { filename: string; device_id: string; date: string; records_count: number; file_size: number }[];
    google_drive_copied: string[];
    exports_dir: string;
  }> {
    return this.request("backups/generate_today", {
      method: "POST",
    });
  }

  /** Tải file sao lưu CSV */
  async downloadBackupBlob(filename: string): Promise<Blob> {
    const cleanBase = this.baseUrl.replace(/\/+$/, "");
    const url = `${cleanBase}/backups/${encodeURIComponent(filename)}?v=${Date.now()}`;
    const usedToken = this.token;
    const headers: Record<string, string> = {};
    if (usedToken) {
      headers["Authorization"] = `Bearer ${usedToken}`;
    }
    const res = await fetch(url, { headers, cache: "no-store" });
    if (!res.ok) {
      if (res.status === 401 && usedToken) {
        this.onUnauthorized?.(usedToken);
        throw new Error("Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.");
      }
      throw new Error(`Không tải được file CSV (HTTP ${res.status}).`);
    }
    return res.blob();
  }
}

export interface RealtimeHandlers {
  deviceId: string;
  onConnectionChange: (connected: boolean) => void;
  onTelemetry: (sample: TelemetrySample) => void;
  onEvent: (event: IrrigationEvent) => void;
  onStatus: (status: "online" | "offline") => void;
}

/** Kết nối WebSocket /ws/sensor_data và tự động nối lại sau 4 giây khi mất kết nối */
export function connectRealtimeSocket(baseUrl: string, handlers: RealtimeHandlers): () => void {
  const clean = baseUrl.trim().replace(/\/+$/, "");
  if (!clean) {
    handlers.onConnectionChange(false);
    return () => {};
  }

  const wsUrl = clean.replace(/^https:\/\//i, "wss://").replace(/^http:\/\//i, "ws://") + "/ws/sensor_data";
  let ws: WebSocket | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let alive = true;

  const connect = () => {
    if (!alive) return;
    try {
      ws = new WebSocket(wsUrl);
      ws.onopen = () => handlers.onConnectionChange(true);
      ws.onerror = () => handlers.onConnectionChange(false);
      ws.onclose = () => {
        handlers.onConnectionChange(false);
        if (alive) timer = setTimeout(connect, 4000);
      };
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data) as Record<string, unknown>;
          if (msg.device_id && String(msg.device_id) !== handlers.deviceId) return;

          if (msg.kind === "telemetry" && msg.data && typeof msg.data === "object") {
            handlers.onTelemetry(normalizeTelemetry(msg.data as Record<string, unknown>, handlers.deviceId));
            handlers.onStatus("online");
          } else if (msg.kind === "event" && msg.data && typeof msg.data === "object") {
            handlers.onEvent(msg.data as IrrigationEvent);
          } else if (msg.kind === "status" && msg.data && typeof msg.data === "object") {
            const st = String((msg.data as { status?: string }).status ?? "offline").toLowerCase();
            handlers.onStatus(st === "online" ? "online" : "offline");
          } else if (msg.data && typeof msg.data === "object") {
            // Tương thích dạng phẳng { device_id, data, timestamp } của tue-minh/IoT_Backend
            handlers.onTelemetry(
              normalizeTelemetry(
                { ...(msg.data as Record<string, unknown>), device_id: msg.device_id, timestamp: msg.timestamp },
                handlers.deviceId
              )
            );
            handlers.onStatus("online");
          }
        } catch {
          // Bỏ qua bản tin JSON không hợp lệ
        }
      };
    } catch {
      handlers.onConnectionChange(false);
    }
  };

  connect();
  return () => {
    alive = false;
    if (timer) clearTimeout(timer);
    ws?.close();
  };
}
