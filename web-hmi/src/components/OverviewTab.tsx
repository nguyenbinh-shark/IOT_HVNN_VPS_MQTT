import React from "react";
import { Clock, Download, Gauge, Play, RotateCcw, Square } from "lucide-react";
import type { AppMode, ControlMode, SelectedSensor, SystemConfig, TelemetrySample, WeatherData, WeatherLocation } from "../types";
import HydraulicSchematic from "./HydraulicSchematic";
import SensorChart from "./SensorChart";
import WeatherForecastCard from "./WeatherForecastCard";

interface OverviewTabProps {
  mode: AppMode;
  sample: TelemetrySample | null;
  history: TelemetrySample[];
  config: SystemConfig;
  canControl: boolean;
  busy: boolean;
  nowMs: number;
  weather: WeatherData | null;
  weatherLocation: WeatherLocation;
  weatherLoading: boolean;
  weatherError: string;
  onRefreshWeather: () => void;
  onSelectWeatherLocation: (loc: WeatherLocation) => void;
  onSearchWeatherLocations: (query: string) => Promise<WeatherLocation[]>;
  onUseGpsWeather: () => void;
  onSyncRtc?: () => void;
  onRowAction: (action: "start" | "stop", row: 1 | 2 | 3) => void;
  onResetWater?: (row?: number) => void;
  onTogglePump: () => void;
  onChangeControlMode: (nextMode: ControlMode) => void;
  onSelectSensor: (sensor: SelectedSensor) => void;
  onOpenChart?: (metric: "soil" | "climate" | "water" | "pump") => void;
  onExportCsv: () => void;
  onDemoToggleTank?: () => void;
  onDemoDrySoil?: () => void;
  onDemoSimulateFault?: (faultType: "ERROR_NO_FLOW" | "ERROR_VALVE_LEAK") => void;
  onDemoHotWeather?: () => void;
}

export default function OverviewTab({
  mode,
  sample,
  history,
  config,
  canControl,
  busy,
  nowMs,
  weather,
  weatherLocation,
  weatherLoading,
  weatherError,
  onRefreshWeather,
  onSelectWeatherLocation,
  onSearchWeatherLocations,
  onUseGpsWeather,
  onSyncRtc,
  onRowAction,
  onResetWater,
  onTogglePump,
  onChangeControlMode,
  onSelectSensor,
  onOpenChart,
  onExportCsv,
  onDemoToggleTank,
  onDemoDrySoil,
  onDemoSimulateFault,
  onDemoHotWeather,
}: OverviewTabProps) {
  const tankOk = sample ? sample.tank_ok : null;
  const isAuto = (sample?.control_mode ?? "manual") === "auto";
  const soil = sample?.soil_pct ?? [null, null, null, null];
  const h2Avg = soil[0] !== null && soil[1] !== null ? (soil[0] + soil[1]) / 2 : soil[0] ?? soil[1] ?? null;
  const h3Avg = soil[2] !== null && soil[3] !== null ? (soil[2] + soil[3]) / 2 : soil[2] ?? soil[3] ?? null;

  const r1 = sample?.rows[0] ?? { id: 1 as const, valve: false, daily_l: 0 };
  const r2 = sample?.rows[1] ?? { id: 2 as const, valve: false, daily_l: 0 };
  const r3 = sample?.rows[2] ?? { id: 3 as const, valve: false, daily_l: 0 };

  const savePct2 = r1.daily_l > 0 ? ((r1.daily_l - r2.daily_l) / r1.daily_l) * 100 : null;
  const savePct3 = r1.daily_l > 0 ? ((r1.daily_l - r3.daily_l) / r1.daily_l) * 100 : null;
  const maxBar = Math.max(r1.daily_l, r2.daily_l, r3.daily_l, 1);

  return (
    <div className="space-y-5">
      {/* 1. SƠ ĐỒ THỦY LỰC & TRẠNG THÁI ĐẦU TIÊN NHÌN THẤY */}
      <HydraulicSchematic
        sample={sample}
        history={history}
        config={config}
        canControl={canControl}
        busy={busy}
        onTogglePump={onTogglePump}
        onToggleRow={onRowAction}
        onResetWater={onResetWater}
        onChangeControlMode={onChangeControlMode}
        onToggleTank={mode === "demo" ? onDemoToggleTank : undefined}
        onSelectSensor={onSelectSensor}
        onOpenChart={onOpenChart}
      />

      {/* 2. 3 THẺ ĐIỀU KHIỂN 3 HÀNG */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {[
          {
            row: r1,
            title: "Hàng A — Hẹn giờ cố định",
            badge: "Đối chứng",
            badgeCls: "bg-amber-100 text-amber-800",
            desc: `Lịch ${String(config.scheduleHour[0]).padStart(2, "0")}:${String(config.scheduleMinute[0]).padStart(2, "0")} & ${String(config.scheduleHour[1]).padStart(2, "0")}:${String(config.scheduleMinute[1]).padStart(2, "0")} • ${
              config.row1Mode === "duration" ? `Mở ${config.row1DurationSec} giây` : `Mục tiêu ${config.targetL[0]} L`
            }`,
            details: (
              <div className="text-xs text-slate-600 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 text-slate-500">
                    <Clock className="w-3.5 h-3.5" /> Chế độ lịch:
                  </span>
                  <span className="font-semibold text-slate-800">
                    {config.row1Mode === "duration" ? `${config.row1DurationSec}s / lần` : `${config.targetL[0]} L / lần`}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Chậu A-1 → A-4:</span>
                  <span className="text-slate-400">Tưới nhỏ giọt (4 béc)</span>
                </div>
              </div>
            ),
          },
          {
            row: r2,
            title: "Hàng B — Theo độ ẩm đất",
            badge: "H = (S1+S2)/2",
            badgeCls: "bg-emerald-100 text-emerald-800",
            desc: `Bật < ${config.low[0]}% • Ngắt > ${config.high[0]}% • Max ${config.targetL[1]} L`,
            details: (
              <div className="text-xs text-slate-600 space-y-1 tabular-nums">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">B-1 (S1) / B-3 (S2):</span>
                  <span className="font-semibold text-slate-800">
                    {soil[0] !== null ? `${soil[0].toFixed(1)}%` : "—"} / {soil[1] !== null ? `${soil[1].toFixed(1)}%` : "—"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Trung bình Hàng B:</span>
                  <span className="font-bold text-emerald-700">{h2Avg !== null ? `${h2Avg.toFixed(1)}%` : "—"}</span>
                </div>
              </div>
            ),
          },
          {
            row: r3,
            title: "Hàng C — Đa cảm biến (VPD)",
            badge: "Đất + Không khí",
            badgeCls: "bg-sky-100 text-sky-800",
            desc: `Cơ sở ${config.low[1]}–${config.high[1]}% • Bù +${config.vpdThresholdBoost}% khi VPD ≥ ${config.vpdHot}`,
            details: (
              <div className="text-xs text-slate-600 space-y-1 tabular-nums">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">C-1 (S3) / C-3 (S4):</span>
                  <span className="font-semibold text-slate-800">
                    {soil[2] !== null ? `${soil[2].toFixed(1)}%` : "—"} / {soil[3] !== null ? `${soil[3].toFixed(1)}%` : "—"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Trung bình Hàng C:</span>
                  <span className="font-bold text-sky-700">{h3Avg !== null ? `${h3Avg.toFixed(1)}%` : "—"}</span>
                </div>
              </div>
            ),
          },
        ].map(({ row, title, badge, badgeCls, desc, details }) => (
          <div key={row.id} className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{title}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">{desc}</p>
                </div>
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${badgeCls}`}>{badge}</span>
              </div>

              <div className="mt-3 pt-3 border-t border-slate-100 space-y-2">
                {details}
                <div className="flex items-center justify-between text-xs pt-1 tabular-nums">
                  <span className="inline-flex items-center gap-1 text-slate-500">
                    <Gauge className="w-3.5 h-3.5" /> Lưu lượng / Hôm nay:
                  </span>
                  <span className="font-bold text-slate-900 inline-flex items-center gap-1.5">
                    {row.flow_lpm != null ? `${row.flow_lpm.toFixed(1)} L/phút • ` : ""}
                    {row.daily_l.toFixed(2)} L
                    {canControl && onResetWater && (
                      <button
                        type="button"
                        onClick={() => onResetWater(row.id)}
                        disabled={busy}
                        className="p-1 rounded-md hover:bg-slate-100 text-slate-400 hover:text-sky-600 transition-colors"
                        title="Đặt lại (Reset) lượng nước hàng này về 0 Lít"
                      >
                        <RotateCcw className="w-3 h-3" />
                      </button>
                    )}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold whitespace-nowrap ${
                  row.mode === "fault_locked"
                    ? "bg-rose-100 text-rose-800"
                    : row.valve
                      ? sample?.pump_on
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-sky-100 text-sky-800"
                      : row.mode === "soaking"
                        ? "bg-amber-100 text-amber-800"
                        : "bg-slate-100 text-slate-600"
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    row.mode === "fault_locked"
                      ? "bg-rose-600 animate-pulse"
                      : row.valve
                        ? sample?.pump_on
                          ? "bg-emerald-600 animate-pulse"
                          : "bg-sky-600"
                        : row.mode === "soaking"
                          ? "bg-amber-500"
                          : "bg-slate-400"
                  }`}
                />
                {row.mode === "fault_locked"
                  ? "Khóa lỗi • Cần xóa lỗi"
                  : row.valve
                    ? sample?.pump_on
                      ? row.mode === "auto"
                        ? "Tự động • Bơm CHẠY"
                        : "Van mở • Bơm CHẠY"
                      : "Van mở • Chờ bật bơm"
                    : row.mode === "soaking"
                      ? "Đang nghỉ thấm"
                      : "Van đang đóng"}
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isAuto || !canControl || busy || row.valve || tankOk === false || (mode === "live" && tankOk === null)}
                  onClick={() => onRowAction("start", row.id)}
                  title={isAuto ? "Đang chạy AUTO — chuyển sang THỦ CÔNG để bấm tay" : "Mở van nhánh này"}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold disabled:opacity-40"
                >
                  <Play className="w-3.5 h-3.5" /> Mở van
                </button>
                <button
                  type="button"
                  disabled={isAuto || !canControl || busy || !row.valve}
                  onClick={() => onRowAction("stop", row.id)}
                  title={isAuto ? "Đang chạy AUTO — chuyển sang THỦ CÔNG để bấm tay" : "Đóng van nhánh này"}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold disabled:opacity-40"
                >
                  <Square className="w-3 h-3" /> Đóng van
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Thanh test nhanh cho chế độ Demo (đặt dưới sơ đồ & thẻ điều khiển để không đẩy sơ đồ xuống) */}
      {mode === "demo" && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-amber-900">
            Công cụ thử tình huống (Demo):
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onDemoToggleTank}
              className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 font-semibold hover:bg-amber-100"
            >
              {tankOk === false ? "Đổ đầy bồn" : "Giả lập bồn cạn"}
            </button>
            <button
              type="button"
              onClick={onDemoDrySoil}
              className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 font-semibold hover:bg-amber-100"
            >
              Làm khô đất (test AUTO)
            </button>
            <button
              type="button"
              onClick={onDemoHotWeather}
              className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 font-semibold hover:bg-amber-100"
            >
              Trời nóng khô (VPD cao)
            </button>
            <button
              type="button"
              onClick={() => onDemoSimulateFault?.("ERROR_NO_FLOW")}
              className="px-2.5 py-1 rounded-lg bg-white border border-rose-300 text-rose-800 font-semibold hover:bg-rose-50"
            >
              Giả lập tắc ống
            </button>
          </div>
        </div>
      )}

      {/* 3. THỜI GIAN THỰC & DỰ BÁO THỜI TIẾT KHU VỰC */}
      <WeatherForecastCard
        nowMs={nowMs}
        config={config}
        sample={sample}
        weather={weather}
        location={weatherLocation}
        loading={weatherLoading}
        error={weatherError}
        canControl={canControl}
        busy={busy}
        onRefresh={onRefreshWeather}
        onSelectLocation={onSelectWeatherLocation}
        onSearchLocations={onSearchWeatherLocations}
        onUseGps={onUseGpsWeather}
        onSyncRtc={onSyncRtc}
      />

      {/* 4. SO SÁNH LƯỢNG NƯỚC 3 PHƯƠNG PHÁP & XUẤT CSV */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-sm font-bold text-slate-800">So sánh lượng nước tiêu thụ theo phương pháp tưới</h2>
            <p className="text-xs text-slate-500">Đánh giá mức độ tiết kiệm nước của Hàng B và Hàng C so với Hàng A (Hẹn giờ đối chứng)</p>
          </div>
          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold"
          >
            <Download className="w-3.5 h-3.5" /> Xuất dữ liệu CSV
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 tabular-nums">
          {[
            { label: "Hàng A — Hẹn giờ (Mốc 0%)", liters: r1.daily_l, save: null, barCls: "bg-amber-500" },
            { label: "Hàng B — Độ ẩm đất", liters: r2.daily_l, save: savePct2, barCls: "bg-emerald-600" },
            { label: "Hàng C — Độ ẩm + Không khí", liters: r3.daily_l, save: savePct3, barCls: "bg-sky-600" },
          ].map((item) => (
            <div key={item.label} className="rounded-xl bg-slate-50 border border-slate-200/70 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-700">{item.label}</span>
                {item.save !== null && (
                  <span className={`font-bold ${item.save >= 0 ? "text-emerald-700" : "text-amber-700"}`}>
                    {item.save >= 0 ? `Tiết kiệm ${item.save.toFixed(1)}%` : `Nhiều hơn ${Math.abs(item.save).toFixed(1)}%`}
                  </span>
                )}
              </div>
              <div className="text-xl font-extrabold text-slate-900">{item.liters.toFixed(2)} Lít</div>
              <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                <div className={`h-full rounded-full ${item.barCls}`} style={{ width: `${Math.min(100, (item.liters / maxBar) * 100)}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 4. BIỂU ĐỒ LỊCH SỬ */}
      <SensorChart
        samples={history}
        config={config}
        onExpand={(m) => onOpenChart?.(m)}
      />
    </div>
  );
}
