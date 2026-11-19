import React, { useEffect, useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  Cpu,
  Download,
  Droplets,
  FileSpreadsheet,
  Gauge,
  HardDrive,
  Lock,
  Maximize2,
  Power,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Sliders,
  Sparkles,
  Thermometer,
  Waves,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import type { AlertItem, AppMode, DeviceStatus, SelectedSensor, SystemConfig, TelemetrySample } from "../types";
import { formatPotName, formatRowName } from "../types";

interface QuickSummaryModalProps {
  open: boolean;
  mode: AppMode;
  deviceId: string;
  deviceStatus: DeviceStatus;
  sample: TelemetrySample | null;
  alerts: AlertItem[];
  config: SystemConfig;
  absenceText?: string | null;
  wateringCount?: number;
  todayWateringCount?: number;
  onClose: () => void;
}

export function QuickSummaryModal({
  open,
  mode,
  deviceId,
  deviceStatus,
  sample,
  alerts,
  config,
  absenceText,
  wateringCount,
  todayWateringCount,
  onClose,
}: QuickSummaryModalProps) {
  if (!open) return null;

  const tankOk = sample ? sample.tank_ok : null;
  const pumpOn = sample?.pump_on ?? false;
  const soil = sample?.soil_pct ?? [null, null, null, null];
  const h2Avg = soil[0] !== null && soil[1] !== null ? (soil[0] + soil[1]) / 2 : soil[0] ?? soil[1] ?? null;
  const h3Avg = soil[2] !== null && soil[3] !== null ? (soil[2] + soil[3]) / 2 : soil[2] ?? soil[3] ?? null;
  const r1 = sample?.rows[0] ?? { id: 1, valve: false, daily_l: 0 };
  const r2 = sample?.rows[1] ?? { id: 2, valve: false, daily_l: 0 };
  const r3 = sample?.rows[2] ?? { id: 3, valve: false, daily_l: 0 };
  const totalL = r1.daily_l + r2.daily_l + r3.daily_l;

  const hasIssue = tankOk === false || alerts.length > 0;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[3px] flex items-center justify-center p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="summary-title" className="quick-summary w-full max-w-2xl max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl bg-white border border-slate-200 shadow-2xl">
        {/* Banner đầu */}
        <div className="bg-gradient-to-r from-[#132a22] via-[#1b4335] to-[#173b31] px-5 py-4 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-400/20 border border-emerald-300/40 flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-emerald-300" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 id="summary-title" className="text-base font-extrabold tracking-tight">Tóm tắt khi bạn vắng mặt</h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-400/20 text-emerald-200 border border-emerald-400/30">
                  {mode === "demo" ? "Demo" : "Live 4G"}
                </span>
              </div>
              <p className="text-xs text-emerald-100 mt-1 leading-relaxed break-words">
                Thiết bị <strong className="text-white">{deviceId}</strong> •{" "}
                {absenceText ? `Vắng mặt khoảng ${absenceText}` : "Lần truy cập này"} •{" "}
                {(sample?.control_mode ?? "manual") === "auto" ? "Chế độ AUTO" : "Chế độ THỦ CÔNG"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-emerald-200 hover:bg-white/10 hover:text-white"
            aria-label="Đóng tóm tắt"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Hộp tóm tắt các sự kiện xảy ra trong thời gian vắng mặt */}
          <div className="summary-report rounded-xl border p-4 flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-emerald-600/10 border border-emerald-600/20 flex items-center justify-center shrink-0 mt-0.5">
              <Sparkles className="w-4 h-4 text-emerald-700" />
            </div>
            <div className="text-xs space-y-1.5 flex-1">
              <div className="summary-heading font-bold text-sm flex flex-wrap items-center justify-between gap-2">
                <span>{absenceText ? `Báo cáo trong ${absenceText} bạn không truy cập` : "Báo cáo tổng hợp tình trạng hệ thống"}</span>
                <span
                  className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                    wateringCount != null && wateringCount > 0
                      ? "bg-emerald-100 text-emerald-800"
                      : todayWateringCount != null && todayWateringCount > 0
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {wateringCount != null && wateringCount > 0
                    ? `Đã tưới ${wateringCount} lượt`
                    : todayWateringCount != null && todayWateringCount > 0
                      ? `Hôm nay: ${todayWateringCount} lượt tưới`
                      : "Không có lượt tưới mới"}
                </span>
              </div>
              <p className="summary-copy leading-7">
                Hệ thống ghi nhận: Tổng lượng nước cấp hôm nay đạt <strong className="font-extrabold text-slate-900">{totalL.toFixed(2)} Lít</strong>. 
                Độ ẩm đất hiện tại: Hàng B đạt <strong className="font-extrabold text-slate-900">{h2Avg != null ? `${h2Avg.toFixed(0)}%` : "—"}</strong>, Hàng C đạt <strong className="font-extrabold text-slate-900">{h3Avg != null ? `${h3Avg.toFixed(0)}%` : "—"}</strong> (Ngưỡng cài đặt: {config.low[0]}–{config.high[0]}%).
                {hasIssue ? " ⚠️ Có cảnh báo phát sinh bên dưới cần kiểm tra!" : " ✅ Toàn bộ hệ thống duy trì an toàn, bồn nước đủ, sẵn sàng vận hành."}
              </p>
            </div>
          </div>
          {/* Trạng thái an toàn / Cảnh báo */}
          {hasIssue ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div className="text-xs">
                <div className="font-bold text-rose-900">
                  {tankOk === false ? "CẢNH BÁO: Bồn nước đang cạn!" : `Có ${alerts.length} cảnh báo cần kiểm tra`}
                </div>
                <div className="text-rose-700 mt-0.5">
                  {tankOk === false
                    ? "Phao báo mức thấp — STM32 đã khóa bơm & van."
                    : alerts[0]?.message}
                </div>
              </div>
            </div>
          ) : (
            <div className="summary-status rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 font-bold">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                Trạng thái tổng quan: An toàn &amp; Sẵn sàng vận hành
              </div>
              <span className={`inline-flex items-center gap-1.5 font-bold ${mode === "live" && deviceStatus === "offline" ? "text-rose-700" : ""}`}>
                {mode === "live" && deviceStatus === "offline" ? (
                  <>
                    <WifiOff className="w-3.5 h-3.5 text-rose-600" /> Mất 4G
                  </>
                ) : (
                  <>
                    <Wifi className="w-3.5 h-3.5 text-emerald-600" /> {mode === "demo" ? "Sẵn sàng" : "4G Online"}
                  </>
                )}
              </span>
            </div>
          )}

          {/* 4 ô trạng thái nhanh */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs tabular-nums">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center justify-between text-slate-500 font-semibold">
                <span>Bơm &amp; Bồn</span>
                <Power className={`w-3.5 h-3.5 ${pumpOn ? "text-emerald-600" : "text-slate-400"}`} />
              </div>
              <div className="mt-1.5 font-extrabold text-slate-900">{pumpOn ? "Bơm CHẠY" : "Bơm DỪNG"}</div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                {tankOk === null ? "Phao: Chờ..." : tankOk ? "Phao: Đủ nước" : "Phao: CẠN"}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center justify-between text-slate-500 font-semibold">
                <span>Không khí</span>
                <Thermometer className="w-3.5 h-3.5 text-amber-500" />
              </div>
              <div className="mt-1.5 font-extrabold text-slate-900">
                {sample?.temp_c != null ? `${sample.temp_c.toFixed(1)}°C` : "—"} •{" "}
                {sample?.rh_pct != null ? `${sample.rh_pct.toFixed(0)}%` : "—"}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                Bốc hơi: {sample?.vpd_kpa != null ? `${sample.vpd_kpa.toFixed(2)} kPa` : "—"}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center justify-between text-slate-500 font-semibold">
                <span>Độ ẩm đất TB</span>
                <Droplets className="w-3.5 h-3.5 text-emerald-600" />
              </div>
              <div className="mt-1.5 font-extrabold text-slate-900">
                B: {h2Avg != null ? `${h2Avg.toFixed(0)}%` : "—"} | C: {h3Avg != null ? `${h3Avg.toFixed(0)}%` : "—"}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                Ngưỡng {config.low[0]}–{config.high[0]}%
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center justify-between text-slate-500 font-semibold">
                <span>Tổng nước</span>
                <Waves className="w-3.5 h-3.5 text-sky-600" />
              </div>
              <div className="mt-1.5 font-extrabold text-slate-900">{totalL.toFixed(2)} Lít</div>
              <div className="mt-0.5 text-[11px] text-slate-500">Cộng dồn hôm nay</div>
            </div>
          </div>

          {/* Trạng thái nhanh 3 hàng */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs tabular-nums">
            {[
              { name: "Hàng A (Hẹn giờ)", row: r1, extra: "Lịch cố định" },
              { name: "Hàng B (Độ ẩm đất)", row: r2, extra: `Ẩm TB: ${h2Avg != null ? `${h2Avg.toFixed(1)}%` : "—"}` },
              { name: "Hàng C (Đa cảm biến)", row: r3, extra: `Ẩm TB: ${h3Avg != null ? `${h3Avg.toFixed(1)}%` : "—"}` },
            ].map((item) => (
              <div
                key={item.row.id}
                className="rounded-xl border border-slate-200 px-3.5 py-2.5 flex items-center justify-between bg-white"
              >
                <div>
                  <div className="font-bold text-slate-800">{item.name}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{item.extra}</div>
                </div>
                <div className="text-right">
                  <span
                    className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      item.row.valve ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {item.row.valve ? "MỞ" : "ĐÓNG"}
                  </span>
                  <div className="font-bold text-slate-900 mt-1">{item.row.daily_l.toFixed(2)} L</div>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
            <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              Mất mạng 4G: STM32 vẫn tự chạy theo thông số đã lưu
            </span>
            <button
              type="button"
              onClick={onClose}
              className="shrink-0 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold shadow-sm"
            >
              Vào sơ đồ giám sát →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface ConnectModalProps {
  open: boolean;
  initialUrl: string;
  busy: boolean;
  error: string;
  onClose: () => void;
  onSubmit: (apiUrl: string, username: string, password: string) => void;
  onRegister?: (apiUrl: string, username: string, name: string, password: string) => Promise<boolean>;
}

export function ConnectBackendModal({
  open,
  initialUrl,
  busy,
  error,
  onClose,
  onSubmit,
  onRegister,
}: ConnectModalProps) {
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [localMsg, setLocalMsg] = useState("");

  useEffect(() => {
    if (open) {
      setLocalMsg("");
    }
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-sm sm:p-5">
      <div role="dialog" aria-modal="true" aria-labelledby="connect-title" className="w-full max-w-[460px] max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-3xl bg-white shadow-2xl ring-1 ring-white/20 sm:max-h-[calc(100dvh-2.5rem)]">
        <div className="relative overflow-hidden bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-800 px-5 pb-5 pt-5 text-white sm:px-6">
          <div className="absolute -right-10 -top-12 h-36 w-36 rounded-full border border-white/10" aria-hidden="true" />
          <div className="relative flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/20"><Server className="h-5 w-5" /></span>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-emerald-200">Plant Watering HMI</p>
              <h3 id="connect-title" className="mt-1 text-lg font-bold leading-tight">Kết nối &amp; tài khoản</h3>
            </div>
            <button type="button" onClick={onClose} aria-label="Đóng" className="rounded-xl p-2 text-emerald-100 hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Chuyển Đăng nhập / Đăng ký Guest */}
        <div className="mx-5 mt-5 grid grid-cols-2 rounded-2xl bg-slate-100 p-1 text-sm font-semibold sm:mx-6" role="tablist" aria-label="Chế độ tài khoản">
          <button
            type="button"
            onClick={() => {
              setAuthMode("login");
              setLocalMsg("");
            }}
            role="tab"
            aria-selected={authMode === "login"}
            className={`rounded-xl px-2 py-2.5 transition-colors ${
              authMode === "login" ? "bg-white text-emerald-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
            }`}
          >
            Đăng nhập
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthMode("register");
              setLocalMsg("");
            }}
            role="tab"
            aria-selected={authMode === "register"}
            className={`rounded-xl px-2 py-2.5 transition-colors ${
              authMode === "register" ? "bg-white text-emerald-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
            }`}
          >
            Đăng ký (Guest)
          </button>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setLocalMsg("");
            if (authMode === "login") {
              onSubmit(initialUrl, username, password);
            } else if (onRegister) {
              const ok = await onRegister(initialUrl, username, fullName || username, password);
              if (ok) {
                setAuthMode("login");
                setLocalMsg("Đã tạo tài khoản bậc Guest (chỉ xem). Bạn có thể đăng nhập ngay.");
              }
            }
          }}
          className="space-y-4 px-5 pb-5 pt-5 text-sm sm:px-6 sm:pb-6"
        >
          {authMode === "register" && (
            <label className="block">
              <span className="mb-1.5 block text-xs font-bold text-slate-700">Tên hiển thị <span className="font-normal text-slate-400">(không bắt buộc)</span></span>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Nhập tên hiển thị"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-100"
              />
            </label>
          )}

          <label className="block">
            <span className="mb-1.5 block text-xs font-bold text-slate-700">Tên đăng nhập</span>
            <input
              type="text"
              required
              minLength={3}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Nhập tên đăng nhập"
              autoComplete="username"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-100"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-bold text-slate-700">
              {authMode === "register" ? "Mật khẩu (tối thiểu 4 ký tự):" : "Mật khẩu:"}
            </span>
            <input
              type="password"
              autoComplete={authMode === "register" ? "new-password" : "current-password"}
              required
              minLength={authMode === "register" ? 4 : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={authMode === "register" ? "Tối thiểu 4 ký tự" : "Nhập mật khẩu tài khoản"}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-100"
            />
          </label>

          {localMsg && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-emerald-800 font-medium">
              {localMsg}
            </div>
          )}

          {error && <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-rose-700 font-medium">{error}</div>}

          <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
            <button type="button" onClick={onClose} className="rounded-xl border border-slate-300 px-4 py-2.5 font-semibold text-slate-600 hover:bg-slate-50">
              Hủy
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 font-bold text-white shadow-sm hover:bg-emerald-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:opacity-40"
            >
              <Lock className="w-3.5 h-3.5" />{" "}
              {busy
                ? "Đang xử lý..."
                : authMode === "register"
                  ? "Tạo tài khoản Guest"
                  : "Đăng nhập & Kết nối"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface SensorInfoModalProps {
  sensor: SelectedSensor | null;
  sample: TelemetrySample | null;
  config: SystemConfig;
  onClose: () => void;
  onOpenConfig?: () => void;
  onUpdatePotRate?: (potCode: string, rateLph: number) => Promise<void>;
  onOpenChart?: (metric: "soil" | "climate" | "water" | "pump") => void;
}

export function SensorInfoModal({
  sensor,
  sample,
  config,
  onClose,
  onOpenConfig,
  onUpdatePotRate,
  onOpenChart,
}: SensorInfoModalProps) {
  const [savingRate, setSavingRate] = useState(false);
  const [rateError, setRateError] = useState("");
  const [dripRateInput, setDripRateInput] = useState<string>(() => {
    if (sensor?.kind === "drip") {
      return String(config.potDripRateLph?.[sensor.potCode] ?? 2);
    }
    return "2";
  });

  useEffect(() => {
    setRateError("");
    if (sensor?.kind === "drip") {
      setDripRateInput(String(config.potDripRateLph?.[sensor.potCode] ?? 2));
    }
    // Seed only when opening another sensor; background refreshes must preserve typing/retries.
  }, [sensor]);

  if (!sensor) return null;

  let title = "";
  let hardware = "";
  let icon: React.ReactNode = <Cpu className="w-5 h-5 text-emerald-700" />;
  let rows: { label: string; value: string }[] = [];
  let note = "";

  if (sensor.kind === "drip") {
    const potCode = sensor.potCode;
    const currentRate = config.potDripRateLph?.[potCode] ?? 2;
    const rowLabel = formatRowName(sensor.row);

    title = `Đầu nhỏ giọt Chậu ${potCode}`;
    hardware = `Đầu nhỏ giọt tại cây Chậu ${potCode} (${rowLabel})`;
    icon = <Droplets className="w-5 h-5 text-sky-600" />;
    rows = [
      { label: "Vị trí", value: `Chậu ${potCode} • ${rowLabel}` },
      { label: "Lưu lượng hiện tại", value: `${currentRate} Lít/giờ` },
    ];
    note = "Bạn có thể đo bằng ống đong thực tế và nhập trực tiếp con số L/h bên dưới. Hệ thống sẽ tự cộng dồn lưu lượng 4 chậu của hàng để tính nước tưới.";
  } else if (sensor.kind === "soil") {
    const val = sample?.soil_pct[sensor.index] ?? null;
    const rowIdx = sensor.row === 2 ? 0 : 1;
    const low = config.low[rowIdx];
    const high = config.high[rowIdx];
    const pairA = sample?.soil_pct[sensor.row === 2 ? 0 : 2] ?? null;
    const pairB = sample?.soil_pct[sensor.row === 2 ? 1 : 3] ?? null;
    const avg = pairA !== null && pairB !== null ? (pairA + pairB) / 2 : pairA ?? pairB ?? null;

    const potCode = formatPotName(sensor.row, sensor.pot);
    const rowLabel = formatRowName(sensor.row);

    title = `Cảm biến độ ẩm đất S${sensor.index + 1} (${rowLabel} • Chậu ${potCode})`;
    hardware = "Cảm biến độ ẩm đất điện dung v1.2 — ADC 12-bit";
    icon = <Droplets className="w-5 h-5 text-emerald-700" />;
    rows = [
      { label: "Giá trị đo hiện tại", value: val !== null ? `${val.toFixed(1)}%` : "Chưa có dữ liệu" },
      { label: `Độ ẩm TB ${rowLabel}`, value: avg !== null ? `${avg.toFixed(1)}%` : "—" },
      { label: "Ngưỡng bật / ngắt", value: `< ${low}% mở van • > ${high}% đóng van` },
      {
        label: "Hiệu chuẩn ADC (Khô / Ướt)",
        value: `${config.soilDry[sensor.index]} / ${config.soilWet[sensor.index]}`,
      },
    ];
    note =
      sensor.row === 3
        ? "Hàng C kết hợp độ ẩm đất TB với nhu cầu bốc hơi không khí để tự động bù ẩm khi trời nóng khô."
        : "STM32 tính trung bình cộng hai cảm biến chậu B-1 & B-3 để đóng/mở van Hàng B.";
  } else if (sensor.kind === "flow") {
    const rowData = sample?.rows[sensor.row - 1];
    const rowLabel = formatRowName(sensor.row);
    const modeDesc =
      sensor.row === 1 && config.row1Mode === "duration"
        ? `Mở ${config.row1DurationSec} giây`
        : `${config.targetL[sensor.row - 1]} Lít`;

    const potRates = config.potDripRateLph ?? {};
    const rowLetter = sensor.row === 1 ? "A" : sensor.row === 2 ? "B" : "C";
    const totalRowLph = [1, 2, 3, 4].reduce((sum, p) => sum + (potRates[`${rowLetter}-${p}`] ?? 2), 0);

    title = `Định mức tưới nhỏ giọt ${rowLabel}`;
    hardware = `Tưới nhỏ giọt 4 chậu (${rowLabel}-1..4) • Tổng ${totalRowLph} L/h`;
    icon = <Gauge className="w-5 h-5 text-sky-700" />;
    rows = [
      { label: "Tổng lưu lượng cả hàng", value: `${totalRowLph} Lít/giờ (~${(totalRowLph / 60).toFixed(2)} L/phút)` },
      { label: "Tổng nước hôm nay", value: rowData ? `${rowData.daily_l.toFixed(2)} Lít` : "0.00 Lít" },
      { label: "Trạng thái van nhánh", value: rowData?.valve ? "Đang MỞ" : "Đang ĐÓNG" },
      { label: "Định lượng / Giới hạn", value: `${modeDesc} • Tối đa ${config.maxSeconds[sensor.row - 1]}s` },
    ];
    note = "Bạn có thể bấm trực tiếp vào từng đầu nhỏ giọt trên sơ đồ để chỉnh riêng lưu lượng L/h của từng chậu.";
  } else {
    title = "Cảm biến không khí tại vườn";
    hardware = "Nhiệt độ & Độ ẩm không khí (vỏ che ngang tán cây)";
    icon = <Thermometer className="w-5 h-5 text-amber-600" />;
    rows = [
      { label: "Nhiệt độ không khí", value: sample?.temp_c != null ? `${sample.temp_c.toFixed(1)} °C` : "—" },
      { label: "Độ ẩm không khí", value: sample?.rh_pct != null ? `${sample.rh_pct.toFixed(1)} %` : "—" },
      { label: "Nhu cầu bốc hơi", value: sample?.vpd_kpa != null ? `${sample.vpd_kpa.toFixed(2)} kPa` : "—" },
      {
        label: "Hiệu chỉnh Hàng C",
        value: `Bốc hơi ≥ ${config.vpdHot} kPa → +${config.vpdThresholdBoost}% ẩm, +${config.vpdVolumeBoost} hệ số nước`,
      },
    ];
    note = "Dùng làm đầu vào điều chỉnh thông minh cho phương pháp tưới Hàng C (nóng khô tăng lượng tưới, mát ẩm giảm).";
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
        <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="p-2 rounded-xl bg-white border border-slate-200 shrink-0">{icon}</div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">{title}</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">{hardware}</p>
            </div>
          </div>
          <button type="button" disabled={savingRate} onClick={onClose} className="p-1 rounded-lg text-slate-400 hover:bg-slate-200/70">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden">
            {rows.map((item) => (
              <div key={item.label} className="px-3.5 py-2.5 flex items-center justify-between gap-3 bg-white">
                <span className="text-slate-500 font-medium">{item.label}</span>
                <span className="font-bold text-slate-900 text-right tabular-nums">{item.value}</span>
              </div>
            ))}
          </div>

          {sensor.kind === "drip" && onUpdatePotRate && (
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <label className="block">
                <span className="text-[11px] font-bold text-slate-700 block">
                  Nhập lưu lượng đo thực tế của đầu nhỏ giọt này (Lít/giờ - L/h):
                </span>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    max="20"
                    disabled={savingRate}
                    value={dripRateInput}
                    onChange={(e) => setDripRateInput(e.target.value)}
                    className="flex-1 px-3 py-1.5 text-sm rounded-lg border border-slate-300 bg-white font-bold text-emerald-800 tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    placeholder="Ví dụ: 2.0"
                  />
                  <span className="text-xs font-semibold text-slate-500">L/h</span>
                  <button
                    type="button"
                    disabled={savingRate}
                    onClick={async () => {
                      const val = Number(dripRateInput);
                      if (!Number.isFinite(val) || val < 0.1 || val > 20) {
                        setRateError("Nhập lưu lượng từ 0.1 đến 20 L/h.");
                        return;
                      }
                      setSavingRate(true);
                      setRateError("");
                      try {
                        await onUpdatePotRate(sensor.potCode, val);
                        onClose();
                      } catch (err) {
                        setRateError(err instanceof Error ? err.message : "Không lưu được lưu lượng. Hãy thử lại.");
                      } finally {
                        setSavingRate(false);
                      }
                    }}
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs"
                  >
                    {savingRate ? "Đang lưu…" : "Lưu"}
                  </button>
                </div>
              </label>
              {rateError && <p role="alert" className="text-xs text-red-700">{rateError}</p>}
            </div>
          )}

          <p className="text-[11px] text-slate-600 bg-emerald-50/70 border border-emerald-200/80 rounded-xl px-3.5 py-2.5 leading-relaxed">
            {note}
          </p>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
            {onOpenChart && sensor.kind !== "drip" && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  const m =
                    sensor.kind === "sht31"
                      ? "climate"
                      : sensor.kind === "soil"
                        ? "soil"
                        : "water";
                  onOpenChart(m);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition-colors shadow-xs"
                title="Mở biểu đồ to chi tiết để xem đầy đủ tất cả các thông số"
              >
                <Maximize2 className="w-3.5 h-3.5" /> Xem biểu đồ to chi tiết
              </button>
            )}
            {sensor.kind !== "drip" && onOpenConfig && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenConfig();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold"
              >
                <Sliders className="w-3.5 h-3.5" /> Chỉnh thông số
              </button>
            )}
            <button
              type="button"
              disabled={savingRate}
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface ConfirmActionModalProps {
  open: boolean;
  title: string;
  description: string;
  danger?: boolean;
  allowSkipConfirm?: boolean;
  onCancel: () => void;
  onConfirm: (dontAskAgain?: boolean) => void;
}

export function ConfirmActionModal({
  open,
  title,
  description,
  danger,
  allowSkipConfirm,
  onCancel,
  onConfirm,
}: ConfirmActionModalProps) {
  const [dontAskAgain, setDontAskAgain] = useState(false);

  useEffect(() => {
    if (open) setDontAskAgain(false);
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xl p-5 space-y-4">
        <div className="flex items-start gap-3">
          {danger && <AlertOctagon className="w-6 h-6 text-rose-600 shrink-0 mt-0.5" />}
          <div>
            <h3 className="text-base font-bold text-slate-900">{title}</h3>
            <p className="text-xs text-slate-600 mt-1.5 whitespace-pre-line leading-relaxed">{description}</p>
          </div>
        </div>

        {allowSkipConfirm && (
          <label className="flex items-center gap-2 rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2 text-xs text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={dontAskAgain}
              onChange={(e) => setDontAskAgain(e.target.checked)}
              className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            <span>Không hỏi lại thao tác van / bơm (có thể bật lại ở mục Cài đặt)</span>
          </label>
        )}

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-bold"
          >
            Hủy bỏ
          </button>
          <button
            type="button"
            onClick={() => onConfirm(dontAskAgain)}
            className={`px-4 py-2 rounded-xl text-white text-xs font-bold ${
              danger ? "bg-rose-600 hover:bg-rose-700" : "bg-emerald-700 hover:bg-emerald-800"
            }`}
          >
            Xác nhận gửi lệnh
          </button>
        </div>
      </div>
    </div>
  );
}

interface CsvExportModalProps {
  open: boolean;
  onClose: () => void;
  deviceId: string;
  devices: { id: string; name?: string }[];
  apiUrl?: string;
}

export function CsvExportModal({
  open,
  onClose,
  deviceId,
  devices,
  apiUrl,
}: CsvExportModalProps) {
  const [selectedDev, setSelectedDev] = useState(deviceId);

  // Mặc định khoảng thời gian: 24 giờ qua
  const [startTime, setStartTime] = useState(() => {
    const d = new Date(Date.now() - 24 * 3600 * 1000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}T${String(d.getHours()).padStart(2, "0")}:00`;
  });
  const [endTime, setEndTime] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}T${String(d.getHours()).padStart(2, "0")}:00`;
  });

  const [checking, setChecking] = useState(false);
  const [checkResult, setCheckResult] = useState<{
    checked: boolean;
    hasData: boolean;
    count: number;
    start?: string;
    end?: string;
    firstRecord?: string;
    lastRecord?: string;
    message?: string;
    error?: string;
  } | null>(null);

  useEffect(() => {
    if (open) {
      setSelectedDev(deviceId);
      setCheckResult(null);
    }
  }, [open, deviceId]);

  if (!open) return null;

  const apiBase = apiUrl || (typeof window !== "undefined" ? window.location.origin : "");

  // Áp dụng các mốc nhanh
  const applyPreset = (preset: "today" | "24h" | "3days" | "7days" | "all") => {
    const now = new Date();
    const endStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}T${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    setEndTime(endStr);
    setCheckResult(null);

    if (preset === "today") {
      setStartTime(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}T00:00`);
    } else if (preset === "24h") {
      const d = new Date(now.getTime() - 24 * 3600 * 1000);
      setStartTime(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`);
    } else if (preset === "3days") {
      const d = new Date(now.getTime() - 3 * 24 * 3600 * 1000);
      setStartTime(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}T00:00`);
    } else if (preset === "7days") {
      const d = new Date(now.getTime() - 7 * 24 * 3600 * 1000);
      setStartTime(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}T00:00`);
    } else if (preset === "all") {
      setStartTime("2026-01-01T00:00");
    }
  };

  // Xác thực kiểm tra dữ liệu
  const handleCheck = async () => {
    setChecking(true);
    setCheckResult(null);
    try {
      const url = `${apiBase}/devices/${encodeURIComponent(selectedDev)}/export_check?start_time=${encodeURIComponent(startTime)}&end_time=${encodeURIComponent(endTime)}`;
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`Máy chủ phản hồi mã lỗi HTTP ${res.status}`);
      }
      const data = await res.json();
      setCheckResult({
        checked: true,
        hasData: Boolean(data.has_data),
        count: data.count || 0,
        start: data.start_time,
        end: data.end_time,
        firstRecord: data.first_record,
        lastRecord: data.last_record,
        message: data.message,
        error: data.error,
      });
    } catch (err: any) {
      setCheckResult({
        checked: true,
        hasData: false,
        count: 0,
        error: err.message || "Không thể kết nối đến Backend kiểm tra dữ liệu.",
      });
    } finally {
      setChecking(false);
    }
  };

  // Tải file CSV
  const handleDownload = () => {
    const downloadUrl = `${apiBase}/devices/${encodeURIComponent(selectedDev)}/export_csv?start_time=${encodeURIComponent(startTime)}&end_time=${encodeURIComponent(endTime)}`;
    const link = document.createElement("a");
    link.href = downloadUrl;
    link.target = "_blank";
    link.download = `dulieu_tuoicay_${selectedDev}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-4 max-h-[90vh] overflow-y-auto transition-colors">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-800 flex items-center justify-center text-emerald-700 dark:text-emerald-400">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                Xuất dữ liệu CSV theo khoảng thời gian
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Lọc dữ liệu cảm biến &amp; lưu lượng nước để phân tích trên Excel / Drive
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Thiết bị trạm */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Chọn thiết bị / Trạm tưới:</label>
          <select
            value={selectedDev}
            onChange={(e) => {
              setSelectedDev(e.target.value);
              setCheckResult(null);
            }}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100"
          >
            {devices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name || d.id} ({d.id})
              </option>
            ))}
          </select>
        </div>

        {/* Chọn nhanh mốc thời gian */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Mốc thời gian nhanh:</span>
            <span className="text-[11px] text-slate-400">Chọn khoảng sẵn có</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: "today" as const, label: "Hôm nay" },
              { id: "24h" as const, label: "24 giờ qua" },
              { id: "3days" as const, label: "3 ngày qua" },
              { id: "7days" as const, label: "7 ngày qua" },
              { id: "all" as const, label: "Toàn bộ" },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id)}
                className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer transition-colors"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Khung nhập thời gian bắt đầu & kết thúc */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-emerald-600" /> Từ ngày &amp; giờ:
            </label>
            <input
              type="datetime-local"
              value={startTime}
              onChange={(e) => {
                setStartTime(e.target.value);
                setCheckResult(null);
              }}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-sky-600" /> Đến ngày &amp; giờ:
            </label>
            <input
              type="datetime-local"
              value={endTime}
              onChange={(e) => {
                setEndTime(e.target.value);
                setCheckResult(null);
              }}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100"
            />
          </div>
        </div>

        {/* Nút kiểm tra dữ liệu */}
        <div className="pt-1">
          <button
            type="button"
            disabled={checking}
            onClick={handleCheck}
            className="w-full py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs disabled:opacity-50"
          >
            {checking ? (
              <RefreshCw className="w-4 h-4 animate-spin text-emerald-600" />
            ) : (
              <Search className="w-4 h-4 text-emerald-600" />
            )}
            {checking ? "Đang truy vấn kiểm tra dữ liệu..." : "Bước 1: Xác thực kiểm tra dữ liệu trong khoảng này"}
          </button>
        </div>

        {/* Kết quả xác thực */}
        {checkResult && (
          <div
            className={`p-3.5 rounded-xl border text-xs space-y-1.5 transition-all ${
              checkResult.error
                ? "bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200"
                : checkResult.hasData
                  ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100"
                  : "bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200"
            }`}
          >
            <div className="flex items-center gap-2 font-black">
              {checkResult.error ? (
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              ) : checkResult.hasData ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              )}
              <span>{checkResult.message || checkResult.error}</span>
            </div>

            {checkResult.hasData && (
              <div className="text-[11px] space-y-0.5 pt-1 border-t border-emerald-200/60 dark:border-emerald-800/60 text-slate-700 dark:text-slate-300">
                <div>
                  <strong>Số lượng bản ghi:</strong>{" "}
                  <span className="font-extrabold text-emerald-700 dark:text-emerald-300">
                    {checkResult.count.toLocaleString("vi-VN")} dòng
                  </span>
                </div>
                {checkResult.firstRecord && (
                  <div>
                    <strong>Bản ghi sớm nhất:</strong> {checkResult.firstRecord}
                  </div>
                )}
                {checkResult.lastRecord && (
                  <div>
                    <strong>Bản ghi muộn nhất:</strong> {checkResult.lastRecord}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Định dạng các cột sẽ xuất */}
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400 space-y-1">
          <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
            <HardDrive className="w-3.5 h-3.5 text-emerald-600" />
            File CSV bao gồm đầy đủ các cột dữ liệu:
          </div>
          <p className="leading-relaxed">
            Thời gian, Nhiệt độ (°C), Độ ẩm không khí (%), Bốc hơi VPD (kPa), Độ ẩm đất Hàng B (Chậu 1, Chậu 3, TB),
            Độ ẩm đất Hàng C (Chậu 1, Chậu 3, TB), Trạng thái bơm, Mực nước bồn, Chế độ điều khiển, Van &amp; Lượng nước
            từng hàng A, B, C (Lít), Tổng nước hôm nay, Cường độ sóng 4G.
          </p>
        </div>

        {/* Nút hành động */}
        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-sm cursor-pointer transition-all"
          >
            <Download className="w-4 h-4" />
            Bước 2: Tải file CSV về máy (.csv)
          </button>
        </div>
      </div>
    </div>
  );
}
