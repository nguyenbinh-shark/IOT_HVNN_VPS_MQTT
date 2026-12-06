import React, { useMemo } from "react";
import { Check, Droplets, Power, RotateCcw, ShieldCheck, Thermometer, Waves, Maximize2 } from "lucide-react";
import type { ControlMode, SelectedSensor, SystemConfig, TelemetrySample } from "../types";
import { formatPotName, formatRowName } from "../types";
import { useThemeLanguage } from "../context/ThemeLanguageContext";

interface HydraulicSchematicProps {
  sample: TelemetrySample | null;
  config: SystemConfig;
  canControl: boolean;
  busy: boolean;
  onTogglePump: () => void;
  onToggleRow: (action: "start" | "stop", row: 1 | 2 | 3) => void;
  onResetWater?: (row?: number) => void;
  onChangeControlMode: (nextMode: ControlMode) => void;
  onToggleTank?: () => void;
  onSelectSensor: (sensor: SelectedSensor) => void;
  onOpenChart?: (metric: "soil" | "climate" | "water" | "pump") => void;
  history?: TelemetrySample[];
}

interface SparkSeries {
  data: (number | null)[];
  color: string;
  areaFill?: string;
  minVal?: number;
  maxVal?: number;
}

function MiniSparkline({
  series,
  height = 28,
  minVal,
  maxVal,
  refLine,
  isBar = false,
  isDark = false,
}: {
  series: SparkSeries[];
  height?: number;
  minVal?: number;
  maxVal?: number;
  refLine?: number;
  isBar?: boolean;
  isDark?: boolean;
}) {
  const w = 200;
  const h = height;
  const pad = 2;

  if (isBar && series.length > 0) {
    const data = series[0].data;
    const len = Math.max(data.length, 1);
    const barW = Math.max(2, (w - pad * 2) / len - 1.5);
    return (
      <div className="w-full h-7 overflow-hidden">
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full" preserveAspectRatio="none">
          {data.map((v, i) => {
            const isActive = v != null && v > 0;
            const x = pad + (i * (w - pad * 2)) / len;
            const barH = isActive ? h - pad * 2 : 4;
            const y = isActive ? pad : h - pad - 4;
            return (
              <rect
                key={i}
                x={x}
                y={y}
                width={barW}
                height={barH}
                rx={1}
                fill={isActive ? series[0].color : isDark ? "#334155" : "#cbd5e1"}
                opacity={isActive ? 0.95 : 0.45}
              />
            );
          })}
        </svg>
      </div>
    );
  }

  const allVals = series.flatMap((s) => s.data.filter((v): v is number => v != null));
  if (allVals.length === 0) {
    return <div className="h-7 flex items-center justify-center text-[10px] text-slate-400">Đang nhận dữ liệu...</div>;
  }

  const globalMin = minVal ?? Math.min(...allVals);
  const globalMax = maxVal ?? Math.max(...allVals, globalMin + 1);
  const globalRange = globalMax - globalMin || 1;

  const getX = (idx: number, len: number) => pad + (idx * (w - pad * 2)) / Math.max(len - 1, 1);

  return (
    <div className="w-full h-7 overflow-hidden">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full" preserveAspectRatio="none">
        {refLine != null && refLine >= globalMin && refLine <= globalMax && (
          <line
            x1={pad}
            x2={w - pad}
            y1={pad + (1 - (refLine - globalMin) / globalRange) * (h - pad * 2)}
            y2={pad + (1 - (refLine - globalMin) / globalRange) * (h - pad * 2)}
            stroke={isDark ? "#64748b" : "#94a3b8"}
            strokeWidth="1"
            strokeDasharray="2,2"
            opacity="0.85"
          />
        )}
        {series.map((s, sIdx) => {
          const sMin = s.minVal ?? globalMin;
          const sMax = s.maxVal ?? globalMax;
          const sRange = sMax - sMin || 1;
          const getY = (val: number) => pad + (1 - (val - sMin) / sRange) * (h - pad * 2);

          const validCoords = s.data
            .map((v, i) => (v != null ? { x: getX(i, s.data.length), y: getY(v) } : null))
            .filter((p): p is { x: number; y: number } => p !== null);

          if (validCoords.length === 0) return null;

          if (validCoords.length < 2) {
            const p = validCoords[0];
            return (
              <g key={sIdx}>
                <line
                  x1={pad}
                  x2={w - pad}
                  y1={p.y}
                  y2={p.y}
                  stroke={s.color}
                  strokeWidth="1.8"
                  strokeDasharray="3,3"
                  opacity="0.8"
                />
                <circle cx={w - pad} cy={p.y} r="2.5" fill={s.color} />
              </g>
            );
          }

          const pointsStr = validCoords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
          const lastCoord = validCoords[validCoords.length - 1];
          const firstCoord = validCoords[0];

          return (
            <g key={sIdx}>
              {s.areaFill && (
                <polygon
                  points={`${pointsStr} ${lastCoord.x.toFixed(1)},${h - pad} ${firstCoord.x.toFixed(1)},${h - pad}`}
                  fill={s.areaFill}
                />
              )}
              <polyline
                fill="none"
                stroke={s.color}
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={pointsStr}
              />
              <circle cx={lastCoord.x} cy={lastCoord.y} r="2.5" fill={s.color} />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

interface PipeRunProps {
  d: string;
  width?: number;
  pressurized: boolean;
  flowing: boolean;
}

function PipeRun({ d, width = 8, pressurized, flowing }: PipeRunProps) {
  const innerW = Math.max(2, width - 3.2);
  return (
    <g className="pointer-events-none">
      {/* Vỏ ống ngoài tạo độ dày 3D */}
      <path
        d={d}
        fill="none"
        stroke={pressurized ? "#0369a1" : "#64748b"}
        strokeWidth={width}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Lòng ống chứa nước */}
      <path
        d={d}
        fill="none"
        stroke={flowing ? "#38bdf8" : pressurized ? "#bae6fd" : "#e2e8f0"}
        strokeWidth={innerW}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Hiệu ứng dòng chảy + bọt khí lấp lánh bên trong lòng ống */}
      {flowing && (
        <>
          <path d={d} fill="none" stroke="#0284c7" strokeWidth={Math.max(2, innerW - 1)} className="animate-pipe-stream" />
          <path
            d={d}
            fill="none"
            stroke="#ffffff"
            strokeWidth={Math.max(1.2, innerW * 0.36)}
            opacity="0.78"
            className="animate-pipe-bubbles"
          />
        </>
      )}
    </g>
  );
}

export default function HydraulicSchematic({
  sample,
  config,
  canControl,
  busy,
  onTogglePump,
  onToggleRow,
  onResetWater,
  onChangeControlMode,
  onToggleTank,
  onSelectSensor,
  onOpenChart,
  history,
}: HydraulicSchematicProps) {
  const { theme, lang, t } = useThemeLanguage();
  const isDark = theme === "dark";
  const tankOk = sample ? sample.tank_ok : null;
  const pumpOn = sample?.pump_on ?? false;
  const controlMode: ControlMode = sample?.control_mode ?? "manual";
  const rows = sample?.rows ?? [
    { id: 1, valve: false, daily_l: 0 },
    { id: 2, valve: false, daily_l: 0 },
    { id: 3, valve: false, daily_l: 0 },
  ];
  const soil = sample?.soil_pct ?? [null, null, null, null];
  const h2Avg = soil[0] !== null && soil[1] !== null ? (soil[0] + soil[1]) / 2 : soil[0] ?? soil[1] ?? null;
  const h3Avg = soil[2] !== null && soil[3] !== null ? (soil[2] + soil[3]) / 2 : soil[2] ?? soil[3] ?? null;
  const totalL = rows[0].daily_l + rows[1].daily_l + rows[2].daily_l;

  const sparkSamples = useMemo(() => {
    if (history && history.length > 0) {
      return history.slice(-24);
    }
    if (sample) return [sample];
    return [];
  }, [history, sample]);

  const pumpHistory = useMemo(() => sparkSamples.map((s) => (s.pump_on ? 1 : 0)), [sparkSamples]);
  const shtTempHistory = useMemo(() => sparkSamples.map((s) => s.temp_c), [sparkSamples]);
  const shtRhHistory = useMemo(() => sparkSamples.map((s) => s.rh_pct), [sparkSamples]);
  const soilH2History = useMemo(
    () =>
      sparkSamples.map((s) =>
        s.soil_pct[0] != null && s.soil_pct[1] != null
          ? (s.soil_pct[0] + s.soil_pct[1]) / 2
          : s.soil_pct[0] ?? s.soil_pct[1]
      ),
    [sparkSamples]
  );
  const soilH3History = useMemo(
    () =>
      sparkSamples.map((s) =>
        s.soil_pct[2] != null && s.soil_pct[3] != null
          ? (s.soil_pct[2] + s.soil_pct[3]) / 2
          : s.soil_pct[2] ?? s.soil_pct[3]
      ),
    [sparkSamples]
  );
  const waterHistory = useMemo(
    () => [1, 2, 3].map((id) => sparkSamples.map((s) => s.rows.find((r) => r.id === id)?.daily_l ?? null)),
    [sparkSamples]
  );

  const tankFill = tankOk === null ? "#cbd5e1" : tankOk ? "#0ea5e9" : "#ef4444";
  const tankStroke = tankOk === null ? "#94a3b8" : tankOk ? "#0284c7" : "#dc2626";

  const isRowFlowing = (idx: 0 | 1 | 2) => {
    const r = rows[idx];
    return r.valve && (r.flow_lpm != null ? r.flow_lpm > 0 : pumpOn);
  };
  const flow1 = isRowFlowing(0);
  const flow2 = isRowFlowing(1);
  const flow3 = isRowFlowing(2);
  const anyValveOpen = rows.some((r) => r.valve);
  const anyValveFlowing = flow1 || flow2 || flow3;
  const mainPipeActive = pumpOn;

  const rowSpecs = [
    {
      id: 3 as const,
      y: 76,
      title: "Hàng C — Đa cảm biến (Đất + KK)",
      sensors: [true, false, true, false],
      soilIdx: [2, -1, 3, -1],
    },
    {
      id: 2 as const,
      y: 186,
      title: "Hàng B — Độ ẩm đất",
      sensors: [true, false, true, false],
      soilIdx: [0, -1, 1, -1],
    },
    {
      id: 1 as const,
      y: 296,
      title: "Hàng A — Hẹn giờ",
      sensors: [false, false, false, false],
      soilIdx: [-1, -1, -1, -1],
    },
  ];

  return (
    <div className="hydraulic-panel bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-3 sm:p-5 shadow-xs space-y-4 transition-colors">
      {/* Tiêu đề, chọn chế độ AUTO / THỦ CÔNG & chú giải */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="hydraulic-heading">
          <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100"><span className="md:hidden">{lang === "vi" ? "Vận hành" : "Operation"}</span><span className="hidden md:inline">{t("schematicTitle")}</span></h2>
          <details className="md:hidden text-xs text-slate-500 dark:text-slate-400 mt-1">
            <summary className="cursor-pointer">{lang === "vi" ? "Thông tin chế độ" : "About this mode"}</summary>
            <p className="pt-1 leading-relaxed">{controlMode === "auto" ? t("autoDesc") : t("manualDesc")}</p>
          </details>
          <p className="hidden md:block text-xs text-slate-500 dark:text-slate-400">
            {controlMode === "auto" ? (
              <>
                <strong>{t("autoMode")}:</strong> {t("autoDesc")}
              </>
            ) : (
              <>
                <strong>{t("manualMode")}:</strong> {t("manualDesc")}
              </>
            )}
          </p>
        </div>

        <div className="hydraulic-mode-controls flex flex-wrap items-center gap-3">
          <div
            className="inline-flex gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs font-bold border border-slate-200/80 dark:border-slate-700"
            role="group"
            aria-label="Chế độ điều khiển STM32"
          >
            <button
              type="button"
              disabled={!canControl || busy}
              aria-pressed={controlMode === "auto"}
              data-mode="auto"
              onClick={() => {
                if (controlMode !== "auto") onChangeControlMode("auto");
              }}
              className="hydraulic-mode-button"
            >
              {controlMode === "auto" && <Check size={14} aria-hidden="true" />}
              {t("autoMode")}
            </button>
            <button
              type="button"
              disabled={!canControl || busy}
              aria-pressed={controlMode === "manual"}
              data-mode="manual"
              onClick={() => {
                if (controlMode !== "manual") onChangeControlMode("manual");
              }}
              className="hydraulic-mode-button"
            >
              {controlMode === "manual" && <Check size={14} aria-hidden="true" />}
              {t("manualMode")}
            </button>
          </div>

          <div className="hidden sm:flex items-center gap-3 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-500" /> {t("valveOpenWater")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> {t("soilSensor")}
            </span>
          </div>
        </div>
      </div>

      {/* Mobile shows current values; each tile opens its detailed chart. */}
      <div className="hydraulic-quick-stats grid grid-cols-2 gap-2 md:hidden">
        <button type="button" className="hydraulic-stat" onClick={() => onOpenChart?.("pump")} disabled={!onOpenChart}
          aria-label={lang === "vi" ? "Xem chi tiết bơm và bồn nước" : "View pump and tank details"}>
          <span className="hydraulic-stat-heading"><span><Power size={14} />{lang === "vi" ? "Bơm & bồn" : "Pump & tank"}</span><Maximize2 size={12} /></span>
          <span className={`hydraulic-stat-value ${sample && pumpOn ? "text-emerald-700 dark:text-emerald-400" : "text-slate-700 dark:text-slate-200"}`}>
            {!sample ? "—" : pumpOn ? (lang === "vi" ? "Đang chạy" : "Running") : (lang === "vi" ? "Đã dừng" : "Stopped")}
          </span>
          <span className={`hydraulic-stat-meta ${tankOk === false ? "text-rose-700 dark:text-rose-300" : "text-slate-500 dark:text-slate-400"}`}>
            {tankOk === null ? (lang === "vi" ? "Bồn: chưa có dữ liệu" : "Tank: no data") : tankOk ? t("tankOk") : t("tankEmpty")}
          </span>
        </button>

        <button type="button" className="hydraulic-stat" onClick={() => (onOpenChart ? onOpenChart("climate") : onSelectSensor({ kind: "sht31" }))}
          aria-label={lang === "vi" ? "Xem biểu đồ nhiệt độ và độ ẩm không khí" : "View temperature and humidity chart"}>
          <span className="hydraulic-stat-heading"><span><Thermometer size={14} />{lang === "vi" ? "Không khí" : "Air"}</span><Maximize2 size={12} /></span>
          <span className="hydraulic-stat-pair">
            <span className="text-amber-700 dark:text-amber-400">{sample?.temp_c != null ? `${sample.temp_c.toFixed(1)}°C` : "—°C"}</span>
            <span className="text-sky-700 dark:text-sky-400">{sample?.rh_pct != null ? `${sample.rh_pct.toFixed(0)}%` : "—%"}</span>
          </span>
          <span className="hydraulic-stat-meta text-slate-500 dark:text-slate-400">VPD {sample?.vpd_kpa != null ? `${sample.vpd_kpa.toFixed(2)} kPa` : "—"}</span>
        </button>

        <button type="button" className="hydraulic-stat" onClick={() => (onOpenChart ? onOpenChart("soil") : onSelectSensor({ kind: "soil", row: 2, pot: 1, index: 0 }))}
          aria-label={lang === "vi" ? "Xem biểu đồ độ ẩm đất hàng B và C" : "View soil moisture chart for rows B and C"}>
          <span className="hydraulic-stat-heading"><span><Droplets size={14} />{lang === "vi" ? "Độ ẩm đất" : "Soil moisture"}</span><Maximize2 size={12} /></span>
          <span className="hydraulic-stat-pair">
            <span className="text-amber-700 dark:text-amber-400"><small>B</small> {h2Avg != null ? `${h2Avg.toFixed(1)}%` : "—%"}</span>
            <span className="text-emerald-700 dark:text-emerald-400"><small>C</small> {h3Avg != null ? `${h3Avg.toFixed(1)}%` : "—%"}</span>
          </span>
          <span className="hydraulic-stat-meta text-slate-500 dark:text-slate-400">{lang === "vi" ? "Trung bình mỗi hàng" : "Average per row"}</span>
        </button>

        <button type="button" className="hydraulic-stat" onClick={() => onOpenChart?.("water")} disabled={!onOpenChart}
          aria-label={lang === "vi" ? "Xem biểu đồ lượng nước tưới hôm nay" : "View today's irrigation water chart"}>
          <span className="hydraulic-stat-heading"><span><Waves size={14} />{lang === "vi" ? "Nước hôm nay" : "Water today"}</span><Maximize2 size={12} /></span>
          <span className="hydraulic-stat-value text-sky-800 dark:text-sky-300">{sample ? totalL.toFixed(2) : "—"} <small>L</small></span>
          <span className="hydraulic-stat-meta hydraulic-water-breakdown text-slate-500 dark:text-slate-400">
            {rows.map((row, index) => <span key={row.id}>{["A", "B", "C"][index]}: {sample ? row.daily_l.toFixed(1) : "—"}</span>)}
          </span>
        </button>
      </div>

      {/* Desktop retains the mini charts and inline controls. */}
      <div className="hidden md:grid grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs tabular-nums">
        {/* Card 1: Bơm & Bồn nước */}
        <div
          onClick={() => onOpenChart?.("pump")}
          className={`rounded-xl border p-2.5 sm:p-3 flex flex-col justify-between transition-colors cursor-pointer group ${
            pumpOn
              ? "bg-emerald-50/70 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 shadow-xs"
              : anyValveOpen
                ? "bg-sky-50/60 dark:bg-sky-950/40 border-sky-300 dark:border-sky-800 shadow-xs"
                : "bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100/70 dark:hover:bg-slate-800 border-slate-200/90 dark:border-slate-700"
          }`}
          title="Bấm để xem phân tích biểu đồ chu kỳ bơm & thiết bị chi tiết"
        >
          <div className="flex items-center justify-between gap-1.5 mb-1">
            <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5 group-hover:text-emerald-600 dark:group-hover:text-emerald-400">
              <Power className={`w-3.5 h-3.5 ${pumpOn ? "text-emerald-600 animate-pulse" : "text-slate-400"}`} />
              {t("pumpAndTank")}
            </span>
            <div className="flex items-center gap-1">
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  tankOk === null
                    ? "bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                    : tankOk
                      ? "bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200"
                      : "bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-200"
                }`}
              >
                <ShieldCheck className="w-3 h-3" />
                {tankOk === null ? t("tankWaiting") : tankOk ? t("tankOk") : t("tankEmpty")}
              </span>
              <Maximize2 className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors" />
            </div>
          </div>

          <div className="flex items-center justify-between my-0.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onTogglePump();
              }}
              disabled={busy}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-black transition-all cursor-pointer shadow-xs disabled:opacity-60 ${
                pumpOn
                  ? "bg-emerald-600 text-white hover:bg-emerald-700 animate-pulse"
                  : anyValveOpen
                    ? "bg-sky-600 text-white hover:bg-sky-700"
                    : "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-600"
              }`}
              title={
                pumpOn
                  ? "Bơm đang chạy — Bấm để TẮT bơm"
                  : anyValveOpen
                    ? "Van đã mở — Bấm để BẬT BƠM 12V"
                    : "Cả 3 van đóng — Hãy mở van trước khi bật bơm"
              }
            >
              <span className={`w-2 h-2 rounded-full ${pumpOn ? "bg-white animate-ping" : "bg-slate-400"}`} />
              {pumpOn ? t("pumpRunning") : anyValveOpen ? t("pumpStart") : t("pumpStopped")}
            </button>
            <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">{t("recentCycles")}</span>
          </div>

          {/* Sparkline trạng thái chạy của bơm */}
          <div className="mt-1">
            <MiniSparkline series={[{ data: pumpHistory, color: "#10b981" }]} isBar isDark={isDark} height={28} />
          </div>

          <div className="mt-1 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-xs bg-emerald-500" /> {t("pumpRunning")}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-xs bg-slate-300 dark:bg-slate-600" /> {t("pumpStopped")}
            </span>
          </div>
        </div>

        {/* Card 2: Không khí (SHT31) */}
        <div
          onClick={() => (onOpenChart ? onOpenChart("climate") : onSelectSensor({ kind: "sht31" }))}
          className="rounded-xl bg-slate-50 dark:bg-slate-800/80 hover:bg-sky-50/50 dark:hover:bg-slate-800 border border-slate-200/90 dark:border-slate-700 p-2.5 sm:p-3 flex flex-col justify-between transition-colors cursor-pointer group"
          title="Bấm để xem phân tích biểu đồ không khí chi tiết"
        >
          <div className="flex items-center justify-between gap-1.5 mb-1">
            <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5 group-hover:text-sky-600 dark:group-hover:text-sky-400">
              <Thermometer className="w-3.5 h-3.5 text-amber-500" />
              {t("airSht31")}
            </span>
            <div className="flex items-center gap-1">
              <span
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                  sample?.vpd_kpa && sample.vpd_kpa >= config.vpdHot
                    ? "bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200"
                    : "bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border border-sky-200/60 dark:border-sky-800"
                }`}
              >
                {t("airBadgeVpd")} {sample?.vpd_kpa != null ? `${sample.vpd_kpa.toFixed(2)} kPa` : "—"}
              </span>
              <Maximize2 className="w-3.5 h-3.5 text-slate-400 group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors" />
            </div>
          </div>

          <div className="flex items-baseline justify-between my-0.5 font-black text-xs">
            <span className="text-amber-600 dark:text-amber-400">
              {sample?.temp_c != null ? `${sample.temp_c.toFixed(1)}°C` : "—"}
            </span>
            <span className="text-sky-600 dark:text-sky-400">
              {sample?.rh_pct != null ? `${sample.rh_pct.toFixed(0)}%` : "—"}
            </span>
          </div>

          {/* Sparkline kép: Nhiệt độ & Độ ẩm */}
          <div className="mt-1">
            <MiniSparkline
              series={[
                { data: shtTempHistory, color: "#f59e0b", minVal: 15, maxVal: 45 },
                { data: shtRhHistory, color: "#0ea5e9", minVal: 20, maxVal: 100 },
              ]}
              isDark={isDark}
              height={28}
            />
          </div>

          <div className="mt-1 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-amber-500" /> {t("temp")}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-sky-500" /> {t("humidity")}
            </span>
          </div>
        </div>

        {/* Card 3: Độ ẩm đất TB */}
        <div
          onClick={() => (onOpenChart ? onOpenChart("soil") : onSelectSensor({ kind: "soil", row: 2, pot: 1, index: 0 }))}
          className="rounded-xl bg-slate-50 dark:bg-slate-800/80 hover:bg-emerald-50/50 dark:hover:bg-slate-800 border border-slate-200/90 dark:border-slate-700 p-2.5 sm:p-3 flex flex-col justify-between transition-colors cursor-pointer group"
          title="Bấm để xem phân tích biểu đồ độ ẩm đất chi tiết"
        >
          <div className="flex items-center justify-between gap-1.5 mb-1">
            <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5 group-hover:text-emerald-600 dark:group-hover:text-emerald-400">
              <Droplets className="w-3.5 h-3.5 text-emerald-500" />
              {t("soilAvg")}
            </span>
            <div className="flex items-center gap-1">
              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-slate-200/70 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                {t("threshold")} &lt;{config.low[0]}%
              </span>
              <Maximize2 className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors" />
            </div>
          </div>

          <div className="flex items-baseline justify-between my-0.5 font-black text-xs">
            <span className="text-amber-700 dark:text-amber-400">
              B: {h2Avg != null ? `${h2Avg.toFixed(1)}%` : "—"}
            </span>
            <span className="text-emerald-700 dark:text-emerald-400">
              C: {h3Avg != null ? `${h3Avg.toFixed(1)}%` : "—"}
            </span>
          </div>

          {/* Sparkline kép độ ẩm đất kèm refLine ngưỡng tưới */}
          <div className="mt-1">
            <MiniSparkline
              series={[
                { data: soilH2History, color: "#d97706" },
                { data: soilH3History, color: "#10b981" },
              ]}
              refLine={config.low[0]}
              isDark={isDark}
              height={28}
            />
          </div>

          <div className="mt-1 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-amber-600" /> B
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-600" /> C
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-0.5 bg-slate-400 dark:bg-slate-500" /> {t("threshold")}
            </span>
          </div>
        </div>

        {/* Card 4: Tổng nước hôm nay */}
        <div
          onClick={() => onOpenChart?.("water")}
          className="rounded-xl bg-slate-50 dark:bg-slate-800/80 hover:bg-sky-50/50 dark:hover:bg-slate-800 border border-slate-200/90 dark:border-slate-700 p-2.5 sm:p-3 flex flex-col justify-between transition-colors cursor-pointer group"
          title="Bấm để xem phân tích biểu đồ nước tưới chi tiết"
        >
          <div className="flex items-center justify-between gap-1.5 mb-1">
            <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5 group-hover:text-sky-600 dark:group-hover:text-sky-400">
              <Waves className="w-3.5 h-3.5 text-sky-600" />
              {t("totalWater")}
            </span>
            <div className="flex items-center gap-1">
              <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                A:{rows[0].daily_l.toFixed(1)} • B:{rows[1].daily_l.toFixed(1)} • C:{rows[2].daily_l.toFixed(1)}
              </span>
              <Maximize2 className="w-3.5 h-3.5 text-slate-400 group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors" />
            </div>
          </div>

          <div className="flex items-center justify-between my-0.5 font-black text-xs">
            <span className="text-sky-800 dark:text-sky-300 text-sm font-extrabold">{totalL.toFixed(2)} Lít</span>
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">{t("today")}</span>
              {canControl && onResetWater && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onResetWater(0);
                  }}
                  disabled={busy}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/60 dark:hover:bg-sky-900/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 transition-colors"
                  title="Đặt lại (Reset) lượng nước cả 3 hàng về 0 Lít"
                >
                  <RotateCcw className="w-2.5 h-2.5" />
                  Đặt lại
                </button>
              )}
            </div>
          </div>

          {/* Ba hàng dùng chung thang đo để so sánh lượng nước tích lũy. */}
          <div className="mt-1">
            <MiniSparkline
              series={[
                { data: waterHistory[0], color: isDark ? "#fbbf24" : "#d97706" },
                { data: waterHistory[1], color: isDark ? "#34d399" : "#059669" },
                { data: waterHistory[2], color: isDark ? "#38bdf8" : "#0284c7" },
              ]}
              minVal={0}
              isDark={isDark}
              height={28}
            />
          </div>

          <div className="mt-1 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1"><span className="h-0.5 w-3 bg-amber-500" /> A</span>
            <span className="inline-flex items-center gap-1"><span className="h-0.5 w-3 bg-emerald-500" /> B</span>
            <span className="inline-flex items-center gap-1"><span className="h-0.5 w-3 bg-sky-500" /> C</span>
            <span>{t("today")} · L</span>
          </div>
        </div>
      </div>

      {/* Sơ đồ SVG: Bể nước (trên) + Máy bơm (dưới) bên trái */}
      <div className="w-full rounded-xl bg-slate-50/70 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 p-2 sm:p-3 transition-colors">
        <svg data-hydraulic="true" viewBox="0 0 610 366" className="w-full h-auto select-none" role="img" aria-label="Sơ đồ thủy lực 3 hàng cà chua">
          <defs>
            <clipPath id="tomato-tank-clip">
              <rect x="31" y="25" width="74" height="90" rx="6" />
            </clipPath>
          </defs>

          {/* Cảm biến không khí SHT31 (bấm để xem chi tiết) */}
          <g
            onClick={() => onSelectSensor({ kind: "sht31" })}
            className="cursor-pointer group outline-none"
            role="button"
            tabIndex={0}
            aria-label="Xem thông tin cảm biến SHT31"
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelectSensor({ kind: "sht31" });
              }
            }}
          >
            <title>Bấm để xem chi tiết cảm biến SHT31</title>
            <rect
              x="315"
              y="6"
              width="280"
              height="36"
              rx="8"
              fill="#fffbeb"
              stroke="#f59e0b"
              strokeWidth="1.4"
              className="group-hover:stroke-amber-600 transition-colors"
            />
            <text textAnchor="middle" className="fill-amber-900 text-[9.5px] font-bold tabular-nums">
              <tspan x="455" y="20">Không khí: {sample?.temp_c != null ? `${sample.temp_c.toFixed(1)}°C` : "—"} · Độ ẩm {sample?.rh_pct != null ? `${sample.rh_pct.toFixed(0)}%` : "—"}</tspan>
              <tspan x="455" y="34">Bốc hơi (VPD): {sample?.vpd_kpa != null ? `${sample.vpd_kpa.toFixed(2)} kPa` : "—"}</tspan>
            </text>
          </g>

          {/* BỒN CHỨA NƯỚC (Phía trên cột nguồn) */}
          <g
            onClick={() => {
              if (onToggleTank) onToggleTank();
            }}
            className={onToggleTank ? "cursor-pointer group outline-none" : "outline-none"}
            role={onToggleTank ? "button" : undefined}
            tabIndex={onToggleTank ? 0 : undefined}
            aria-label={onToggleTank ? "Đổi trạng thái bồn nước (Demo)" : "Trạng thái bồn nước"}
            onKeyDown={(e) => {
              if (onToggleTank && (e.key === "Enter" || e.key === " ")) {
                e.preventDefault();
                onToggleTank();
              }
            }}
          >
            <title>
              {onToggleTank
                ? "Bồn chứa nước (Demo) — bấm để giả lập Bồn Đầy / Bồn Cạn"
                : tankOk === null
                  ? "Đang chờ dữ liệu công tắc phao"
                  : tankOk
                    ? "Bồn đủ nước (Phao nổi)"
                    : "CẢNH BÁO: Bồn cạn (Phao chìm)"}
            </title>

            {/* Nắp & thân bồn */}
            <rect x="46" y="15" width="44" height="7" rx="3" fill="#475569" />
            <rect
              x="28"
              y="22"
              width="80"
              height="96"
              rx="9"
              fill="#ffffff"
              stroke={tankStroke}
              strokeWidth="2.2"
              className={onToggleTank ? "group-hover:stroke-sky-600 transition-colors" : undefined}
            />

            {/* Khối nước & sóng chu kỳ 48px chạy mượt bên trong */}
            <g clipPath="url(#tomato-tank-clip)">
              <g
                className="tank-transition"
                style={{
                  transform:
                    tankOk === false
                      ? "translateY(70px)"
                      : tankOk === null
                        ? "translateY(42px)"
                        : "translateY(18px)",
                }}
              >
                <path
                  d="M 18 28 Q 30 24 42 28 T 66 28 T 90 28 T 114 28 T 138 28 T 162 28 L 162 130 L 18 130 Z"
                  fill={tankFill}
                  opacity="0.22"
                  className={tankOk !== false ? "animate-water-wave" : undefined}
                />
                <path
                  d="M 18 30 Q 30 33 42 30 T 66 30 T 90 30 T 114 30 T 138 30 T 162 30 L 162 130 L 18 130 Z"
                  fill={tankFill}
                  opacity="0.32"
                  className={tankOk !== false ? "animate-water-wave" : undefined}
                  style={{ animationDuration: pumpOn && tankOk ? "1.6s" : "2.8s" }}
                />
              </g>

              {/* Vạch chia mực nước */}
              <line x1="34" y1="45" x2="42" y2="45" stroke="#94a3b8" strokeWidth="1.2" />
              <line x1="34" y1="68" x2="45" y2="68" stroke="#94a3b8" strokeWidth="1.4" />
              <line x1="34" y1="91" x2="42" y2="91" stroke="#94a3b8" strokeWidth="1.2" />

              {/* Dây dẫn & công tắc phao */}
              <line
                x1="90"
                y1="25"
                x2="90"
                y2={tankOk === false ? 96 : tankOk === null ? 68 : 44}
                stroke="#64748b"
                strokeWidth="1.4"
                strokeDasharray="2 2"
              />
              <g
                className="tank-transition"
                style={{
                  transform:
                    tankOk === false
                      ? "translateY(52px)"
                      : tankOk === null
                        ? "translateY(24px)"
                        : "translateY(0px)",
                }}
              >
                {tankOk === false && <circle cx="90" cy="44" r="9" fill="#ef4444" className="animate-coil-pulse" />}
                <circle
                  cx="90"
                  cy="44"
                  r="5.5"
                  fill={tankOk === null ? "#94a3b8" : tankOk ? "#10b981" : "#dc2626"}
                  stroke="#ffffff"
                  strokeWidth="1.4"
                />
              </g>

              {/* Lưới lọc đầu hút */}
              <rect x="33" y="102" width="9" height="12" rx="2" fill="#475569" />
              <line x1="36" y1="104" x2="36" y2="112" stroke="#cbd5e1" strokeWidth="1" />
              <line x1="39" y1="104" x2="39" y2="112" stroke="#cbd5e1" strokeWidth="1" />
            </g>

            {/* Nhãn Bồn nước */}
            <text x="66" y="68" textAnchor="middle" className="fill-slate-800 text-[11px] font-extrabold">
              Bồn nước
            </text>
            <text x="66" y="82" textAnchor="middle" className="fill-slate-600 text-[9.5px] font-bold">
              {tankOk === null ? "Chờ..." : tankOk ? "Phao: OK" : "Phao: CẠN"}
            </text>

            {/* Badge trạng thái dưới đáy bồn */}
            <rect
              x="32"
              y="122"
              width="72"
              height="16"
              rx="5"
              fill={tankOk === null ? "#f1f5f9" : tankOk ? "#dcfce7" : "#fee2e2"}
              stroke={tankOk === null ? "#cbd5e1" : tankOk ? "#16a34a" : "#dc2626"}
              strokeWidth="1"
            />
            <text
              x="68"
              y="133"
              textAnchor="middle"
              className={`text-[9px] font-extrabold ${
                tankOk === null ? "fill-slate-600" : tankOk ? "fill-emerald-800" : "fill-rose-700"
              }`}
            >
              {tankOk === null ? "BỒN: CHỜ" : tankOk ? "BỒN: ĐỦ" : "BỒN: CẠN!"}
            </text>
            {onToggleTank && (
              <text x="68" y="149" textAnchor="middle" className="fill-slate-600 dark:fill-slate-300 text-[8.5px] font-semibold">
                (Bấm test phao)
              </text>
            )}
          </g>

          {/* Ống hút 3D bo góc từ đáy trái Bồn đi xuống họng hút Bơm */}
          <PipeRun
            d="M 28 108 L 20 108 Q 14 108 14 114 L 14 252 Q 14 258 20 258 L 36 258"
            width={8.5}
            pressurized={tankOk !== false}
            flowing={mainPipeActive}
          />

          {/* Ống đẩy 3D từ Bơm -> Ngã ba ống góp (132, 258) */}
          <PipeRun d="M 100 258 L 132 258" width={9} pressurized={mainPipeActive} flowing={mainPipeActive && anyValveFlowing} />

          {/* Ống góp đứng phân phối có hướng chảy thực tế: đi LÊN tới Hàng B & Hàng C, đi XUỐNG tới Hàng A */}
          <PipeRun
            d="M 132 258 L 132 186"
            width={9}
            pressurized={mainPipeActive}
            flowing={flow3 || flow2}
          />
          <PipeRun
            d="M 132 186 L 132 82 Q 132 76 138 76 L 158 76"
            width={8.5}
            pressurized={mainPipeActive}
            flowing={flow3}
          />
          <PipeRun d="M 132 186 L 158 186" width={8} pressurized={mainPipeActive} flowing={flow2} />
          <PipeRun
            d="M 132 258 L 132 290 Q 132 296 138 296 L 158 296"
            width={8.5}
            pressurized={mainPipeActive}
            flowing={flow1}
          />

          {/* Các khớp nối PVC Tê chia 3 ngã tại ống góp (giữ nguyên góc cua bo tròn ở Hàng C và Hàng A) */}
          <g className="pointer-events-none">
            {/* Ngã ba từ bơm vào ống góp */}
            <rect x="125" y="251" width="14" height="14" rx="3" fill="#334155" />
            <circle cx="132" cy="258" r="3" fill={mainPipeActive ? "#38bdf8" : "#94a3b8"} />
            {/* Ngã ba Hàng B */}
            <rect x="125" y="179" width="14" height="14" rx="3" fill="#334155" />
            <circle cx="132" cy="186" r="3" fill={flow2 ? "#38bdf8" : "#94a3b8"} />
          </g>

          {/* BƠM MÀNG 12V (Phía dưới Bồn nước, tâm cy=258) */}
          <g
            onClick={() => {
              if (!busy) onTogglePump();
            }}
            className={`${!pumpOn && !anyValveOpen ? "cursor-not-allowed" : "cursor-pointer"} group outline-none`}
            role="button"
            tabIndex={0}
            aria-label={pumpOn ? "Tắt bơm 12V" : "Bật bơm 12V"}
            onKeyDown={(e) => {
              if ((e.key === "Enter" || e.key === " ") && !busy) {
                e.preventDefault();
                onTogglePump();
              }
            }}
          >
            <title>
              {!canControl
                ? "Bậc Guest chỉ được xem — đăng nhập User/Admin để điều khiển bơm"
                : pumpOn
                  ? "Bơm 12V đang chạy — bấm để TẮT bơm"
                  : anyValveOpen
                    ? "Bơm 12V đang dừng — bấm để BẬT bơm"
                    : "Cả 3 van đang đóng — cần mở ít nhất 1 van để bơm chạy"}
            </title>

            <rect x="30" y="186" width="76" height="134" rx="12" fill="transparent" />
            {pumpOn && (
              <rect
                x="38"
                y="194"
                width="60"
                height="84"
                rx="12"
                fill="#10b981"
                className="animate-coil-pulse pointer-events-none"
              />
            )}

            {/* Chân đế cao su chống rung */}
            <rect x="44" y="273" width="9" height="6" rx="1.5" fill="#334155" />
            <rect x="83" y="273" width="9" height="6" rx="1.5" fill="#334155" />

            {/* Họng hút trái & họng đẩy phải */}
            <rect x="34" y="251" width="9" height="14" rx="2" fill={pumpOn ? "#0284c7" : "#64748b"} />
            <rect x="93" y="251" width="9" height="14" rx="2" fill={pumpOn ? "#0284c7" : "#64748b"} />

            {/* Đầu bơm màng */}
            <rect
              x="41"
              y="235"
              width="54"
              height="39"
              rx="6"
              fill="#ffffff"
              stroke={pumpOn ? "#10b981" : "#64748b"}
              strokeWidth="2"
              className="group-hover:stroke-emerald-600 transition-colors"
            />

            {/* Buồng bơm mặt cắt trong suốt */}
            <rect
              x="47"
              y="241"
              width="42"
              height="27"
              rx="4"
              fill={pumpOn ? "#bae6fd" : "#f1f5f9"}
              stroke={pumpOn ? "#0284c7" : "#cbd5e1"}
              strokeWidth="1"
            />

            {/* Dòng nước đẩy qua buồng bơm */}
            {pumpOn && (
              <line
                x1="40"
                y1="259"
                x2="96"
                y2="259"
                stroke="#0284c7"
                strokeWidth="4"
                className="animate-water-flow"
              />
            )}

            {/* Thanh truyền + màng bơm dập lên xuống mượt */}
            <g className={pumpOn ? "animate-diaphragm" : ""}>
              <line x1="68" y1="237" x2="68" y2="250" stroke="#475569" strokeWidth="2.4" />
              <path d="M51 252 Q68 246 85 252 L85 256 Q68 251 51 256 Z" fill={pumpOn ? "#059669" : "#64748b"} />
            </g>

            {/* Van 1 chiều hút & đẩy */}
            <polygon points="49,261 54,258 54,264" fill={pumpOn ? "#0284c7" : "#94a3b8"} />
            <polygon points="87,261 82,258 82,264" fill={pumpOn ? "#0284c7" : "#94a3b8"} />

            {/* Thân motor DC 12V phía trên */}
            <rect
              x="49"
              y="197"
              width="38"
              height="38"
              rx="5"
              fill={pumpOn ? "#064e3b" : "#1e293b"}
              stroke={pumpOn ? "#10b981" : "#334155"}
              strokeWidth={pumpOn ? "2" : "1.5"}
            />
            <rect x="58" y="191" width="20" height="6" rx="1.5" fill="#475569" />
            <line x1="63" y1="186" x2="63" y2="191" stroke="#ef4444" strokeWidth="1.8" />
            <line x1="73" y1="186" x2="73" y2="191" stroke="#0f172a" strokeWidth="1.8" />

            {/* Quạt làm mát motor dịch tâm về (0, 0) tại (68, 216) */}
            <circle
              cx="68"
              cy="216"
              r="11.5"
              fill={pumpOn ? "#022c22" : "#0f172a"}
              stroke={pumpOn ? "#34d399" : "#64748b"}
              strokeWidth="1.3"
            />
            <g transform="translate(68, 216)">
              <g className={pumpOn ? "animate-rotor-smooth" : ""}>
                <path d="M0 -10 C3 -6 3 -3 0 0 C-3 -3 -3 -6 0 -10 Z" fill={pumpOn ? "#6ee7b7" : "#94a3b8"} />
                <path d="M10 0 C6 3 3 3 0 0 C3 -3 6 -3 10 0 Z" fill={pumpOn ? "#6ee7b7" : "#94a3b8"} />
                <path d="M0 10 C-3 6 -3 3 0 0 C3 3 3 6 0 10 Z" fill={pumpOn ? "#6ee7b7" : "#94a3b8"} />
                <path d="M-10 0 C-6 -3 -3 -3 0 0 C-3 3 -6 3 -10 0 Z" fill={pumpOn ? "#6ee7b7" : "#94a3b8"} />
                <circle cx="0" cy="0" r="2.6" fill={pumpOn ? "#ffffff" : "#e2e8f0"} />
              </g>
            </g>

            {/* Đèn LED báo nguồn 12V */}
            {pumpOn && <circle cx="81" cy="203" r="4.5" fill="#22c55e" className="animate-coil-pulse pointer-events-none" />}
            <circle cx="81" cy="203" r="2.3" fill={pumpOn ? "#4ade80" : "#475569"} />

            {/* Nhãn trạng thái ngay dưới bơm */}
            <rect
              x="33"
              y="285"
              width="70"
              height="16"
              rx="5"
              fill={pumpOn ? "#059669" : "#f1f5f9"}
              stroke={pumpOn ? "#047857" : "#cbd5e1"}
              strokeWidth="1"
            />
            <text
              x="68"
              y="296"
              textAnchor="middle"
              className={`text-[9px] font-extrabold ${pumpOn ? "fill-white" : "fill-slate-600"}`}
            >
              {pumpOn ? "BƠM: CHẠY" : "BƠM: DỪNG"}
            </text>
            <text x="68" y="312" textAnchor="middle" className={`${anyValveOpen && !pumpOn ? "fill-sky-700 dark:fill-sky-300" : "fill-slate-600 dark:fill-slate-300"} text-[8.5px] font-semibold`}>
              {pumpOn ? "(Bấm để tắt bơm)" : anyValveOpen ? "(Bấm để BẬT BƠM)" : "(Mở van trước)"}
            </text>
          </g>

          {/* 3 Nhánh hàng */}
          {rowSpecs.map((spec) => {
            const rowIndex = (spec.id - 1) as 0 | 1 | 2;
            const rowData = rows[rowIndex];
            const active = rowData.valve;
            const isFlowing = isRowFlowing(rowIndex);
            const y = spec.y;

            return (
              <g key={spec.id}>
                {/* Ống PE16 chạy thẳng từ sau van qua cả 4 chậu + nút bịt cuối ống */}
                <PipeRun
                  d={`M 226 ${y} L 575 ${y}`}
                  width={7.5}
                  pressurized={active && pumpOn}
                  flowing={isFlowing}
                />
                {/* Nút bịt cuối ống PE16 */}
                <rect x="573" y={y - 5} width="8" height="10" rx="2.5" fill="#334155" />

                {/* Nhãn Hàng */}
                <text x="285" y={y - 20} className="fill-slate-700 dark:fill-slate-100 text-[11px] font-bold">
                  {spec.title}
                </text>

                {/* VAN ĐIỆN TỪ 12V (vx = 192) */}
                <g
                  onClick={() => {
                    if (!busy) onToggleRow(active ? "stop" : "start", spec.id);
                  }}
                  className="cursor-pointer group outline-none"
                  role="button"
                  tabIndex={0}
                  aria-label={`${active ? "Đóng" : "Mở"} van điện từ ${formatRowName(spec.id)}`}
                  onKeyDown={(e) => {
                    if ((e.key === "Enter" || e.key === " ") && !busy) {
                      e.preventDefault();
                      onToggleRow(active ? "stop" : "start", spec.id);
                    }
                  }}
                >
                  <title>{active ? `Van ${formatRowName(spec.id)} đang MỞ — bấm để ĐÓNG` : `Van ${formatRowName(spec.id)} đang ĐÓNG — bấm để MỞ`}</title>

                  {active && (
                    <rect
                      x="172"
                      y={y - 36}
                      width="40"
                      height="26"
                      rx="6"
                      fill="#10b981"
                      className="animate-coil-pulse pointer-events-none"
                    />
                  )}

                  <rect x="156" y={y - 35} width="72" height="72" rx="8" fill="transparent" />

                  <rect
                    x="158"
                    y={y - 7}
                    width="68"
                    height="14"
                    rx="2.5"
                    fill="#f8fafc"
                    stroke={active ? "#0284c7" : "#94a3b8"}
                    strokeWidth="1.4"
                    className="group-hover:stroke-emerald-600 transition-colors"
                  />
                  <line x1="162" y1={y - 6} x2="162" y2={y + 6} stroke="#cbd5e1" strokeWidth="1" />
                  <line x1="166" y1={y - 6} x2="166" y2={y + 6} stroke="#cbd5e1" strokeWidth="1" />
                  <line x1="218" y1={y - 6} x2="218" y2={y + 6} stroke="#cbd5e1" strokeWidth="1" />
                  <line x1="222" y1={y - 6} x2="222" y2={y + 6} stroke="#cbd5e1" strokeWidth="1" />

                  <rect
                    x="174"
                    y={y - 9}
                    width="36"
                    height="21"
                    rx="3"
                    fill="#ffffff"
                    stroke={active ? "#0284c7" : "#94a3b8"}
                    strokeWidth="1.4"
                  />
                  <rect x="177" y={y + 11} width="6" height="4" rx="1" fill="#cbd5e1" />
                  <rect x="201" y={y + 11} width="6" height="4" rx="1" fill="#cbd5e1" />

                  <rect
                    x="179"
                    y={y - 6}
                    width="26"
                    height="14"
                    rx="2"
                    fill={active ? "#e0f2fe" : "#f1f5f9"}
                    stroke="#cbd5e1"
                    strokeWidth="0.9"
                  />

                  {isFlowing && (
                    <line
                      x1="160"
                      y1={y + 1}
                      x2="224"
                      y2={y + 1}
                      stroke="#0ea5e9"
                      strokeWidth="3"
                      className="animate-water-flow"
                    />
                  )}

                  <path
                    d={`M189 ${y - 6} L195 ${y - 4} L189 ${y - 2} L195 ${y}`}
                    fill="none"
                    stroke="#64748b"
                    strokeWidth="1.2"
                    className="valve-spring"
                    style={{ transform: active ? "scaleY(0.35)" : "scaleY(1)" }}
                  />

                  <g className="valve-plunger" style={{ transform: active ? "translateY(-6.5px)" : "translateY(0px)" }}>
                    <rect x="188" y={y - 5} width="8" height="8" rx="1.5" fill={active ? "#059669" : "#475569"} />
                    <rect x="184" y={y + 2} width="16" height="3.5" rx="1" fill={active ? "#10b981" : "#e11d48"} />
                  </g>

                  <rect x="174" y={y - 12} width="36" height="3.5" rx="1" fill="#cbd5e1" stroke="#64748b" strokeWidth="0.8" />
                  <circle cx="178" cy={y - 11.5} r="1.4" fill="#475569" />
                  <circle cx="206" cy={y - 11.5} r="1.4" fill="#475569" />

                  <rect
                    x="178"
                    y={y - 32}
                    width="28"
                    height="20"
                    rx="3"
                    fill="#1e293b"
                    stroke={active ? "#10b981" : "#0f172a"}
                    strokeWidth="1.2"
                  />
                  <rect x="183" y={y - 32} width="18" height="20" rx="1.5" fill="#cbd5e1" stroke="#64748b" strokeWidth="0.9" />
                  <circle cx="192" cy={y - 22} r="3" fill={active ? "#10b981" : "#64748b"} />
                  {active && <circle cx="192" cy={y - 22} r="1.3" fill="#ecfdf5" />}

                  <rect x="206" y={y - 30} width="5" height="9" rx="1" fill="#0f172a" />
                  <line x1="211" y1={y - 28} x2="219" y2={y - 28} stroke={active ? "#f59e0b" : "#94a3b8"} strokeWidth="1.6" />
                  <line x1="211" y1={y - 24} x2="219" y2={y - 24} stroke={active ? "#f59e0b" : "#94a3b8"} strokeWidth="1.6" />

                  <rect
                    x="167"
                    y={y + 18}
                    width="50"
                    height="16"
                    rx="5"
                    fill={
                      rowData.mode === "fault_locked"
                        ? "#fee2e2"
                        : active
                          ? "#dcfce7"
                          : rowData.mode === "soaking"
                            ? "#fef3c7"
                            : "#f1f5f9"
                    }
                    stroke={
                      rowData.mode === "fault_locked"
                        ? "#dc2626"
                        : active
                          ? "#16a34a"
                          : rowData.mode === "soaking"
                            ? "#d97706"
                            : "#cbd5e1"
                    }
                    strokeWidth="1"
                  />
                  <text
                    x="192"
                    y={y + 29}
                    textAnchor="middle"
                    className={`text-[8.5px] font-extrabold ${
                      rowData.mode === "fault_locked"
                        ? "fill-rose-700"
                        : active
                          ? "fill-emerald-800"
                          : rowData.mode === "soaking"
                            ? "fill-amber-800"
                            : "fill-slate-600"
                    }`}
                  >
                    {rowData.mode === "fault_locked"
                      ? "KHÓA LỖI"
                      : active
                        ? "VAN MỞ"
                        : rowData.mode === "soaking"
                          ? "NGHỈ THẤM"
                          : "VAN ĐÓNG"}
                  </text>
                </g>

                {/* Thẻ thể tích nước tích lũy của Hàng (đặt gọn gàng ngay dưới Van) */}
                <g
                  className={canControl && onResetWater ? "cursor-pointer group" : ""}
                  onClick={canControl && onResetWater ? () => onResetWater(spec.id) : undefined}
                >
                  <title>
                    {canControl && onResetWater
                      ? `Bấm để đặt lại (reset) lượng nước ${spec.title} về 0 L`
                      : `Lượng nước tích lũy hôm nay (${spec.title}): ${rowData.daily_l.toFixed(2)} L`}
                  </title>
                  <rect
                    x="156"
                    y={y + 16}
                    width="72"
                    height="16"
                    rx="5"
                    fill={isFlowing ? "#e0f2fe" : "#ffffff"}
                    stroke={isFlowing ? "#0284c7" : "#cbd5e1"}
                    strokeWidth="1"
                    className={canControl && onResetWater ? "transition-colors hover:stroke-sky-500 hover:fill-sky-50" : "transition-colors"}
                  />
                  <text
                    x="192"
                    y={y + 27.5}
                    textAnchor="middle"
                    className={`text-[9px] font-extrabold tabular-nums select-none ${isFlowing ? "fill-sky-900" : "fill-slate-700"}`}
                  >
                    {canControl && onResetWater ? `${rowData.daily_l.toFixed(2)} L ↺` : `${rowData.daily_l.toFixed(2)} L`}
                  </text>
                </g>

                {/* 4 Chậu cà chua (kéo gần lại van: x bắt đầu từ 285) */}
                {[0, 1, 2, 3].map((potIdx) => {
                  const cx = 285 + potIdx * 88;
                  const sIdx = spec.soilIdx[potIdx];
                  const moisture = sIdx >= 0 ? soil[sIdx] : null;
                  const hasSensor = spec.sensors[potIdx];
                  const isMoist = moisture !== null ? moisture >= config.low[spec.id === 3 ? 1 : 0] : false;
                  const soilColor = isFlowing ? "#475569" : isMoist ? "#6b4c35" : "#a68563";

                  const potCode = formatPotName(spec.id, (potIdx + 1) as 1 | 2 | 3 | 4);
                  const potRateLph = config.potDripRateLph?.[potCode] ?? 2;
                  return (
                    <g key={potIdx}>
                      {/* Dây nhỏ giọt & khởi thủy từ ống PE16 thả vào mép trái chậu */}
                      <PipeRun d={`M ${cx - 14} ${y} L ${cx - 14} ${y + 15}`} width={4.2} pressurized={active && pumpOn} flowing={isFlowing} />
                      <rect x={cx - 16.5} y={y - 2} width="5" height="5" rx="1.5" fill="#334155" />
                      <rect x={cx - 16.5} y={y + 13} width="5" height="3.5" rx="1" fill="#334155" />

                      {/* NÚT CHỈNH LƯU LƯỢNG RÕ RÀNG (Interactive Pill có icon bút chì ✎) */}
                      <g
                        onClick={() => onSelectSensor({ kind: "drip", row: spec.id, pot: (potIdx + 1) as 1 | 2 | 3 | 4, potCode })}
                        className="cursor-pointer group outline-none"
                        role="button"
                        tabIndex={0}
                        aria-label={`Bấm để chỉnh lưu lượng đầu nhỏ giọt chậu ${potCode}`}
                      >
                        <title>{`Đầu giọt Chậu ${potCode}: ${potRateLph} L/h — BẤM ĐỂ CHỈNH SỬA`}</title>
                        {/* Viền bóng sáng khi hover */}
                        <rect
                          x={cx - 39}
                          y={y - 17}
                          width="38"
                          height="14"
                          rx="4"
                          fill="#ffffff"
                          stroke={isFlowing ? "#0284c7" : "#059669"}
                          strokeWidth="1.2"
                          className="group-hover:fill-emerald-50 group-hover:stroke-emerald-600 transition-all drop-shadow-xs"
                        />
                        <text
                          x={cx - 20}
                          y={y - 7}
                          textAnchor="middle"
                          className="fill-emerald-800 text-[8px] font-black tabular-nums pointer-events-none group-hover:fill-emerald-900"
                        >
                          {potRateLph}L/h ✎
                        </text>
                      </g>

                      {/* Giọt nước rơi mượt khi nhánh đang có dòng chảy */}
                      {isFlowing && (
                        <path
                          d={`M${cx - 14} ${y + 17} C${cx - 16} ${y + 19.8} ${cx - 16} ${y + 21.3} ${cx - 14} ${y + 21.3} C${cx - 12} ${y + 21.3} ${cx - 12} ${y + 19.8} ${cx - 14} ${y + 17} Z`}
                          fill="#0ea5e9"
                          className="animate-drip"
                          style={{ animationDelay: `${potIdx * 0.22}s` }}
                        />
                      )}

                      {/* Cây cà chua mọc lên từ mặt đất chậu */}
                      <line x1={cx + 2} y1={y + 24} x2={cx + 2} y2={y + 9} stroke="#15803d" strokeWidth="2" strokeLinecap="round" />
                      <path
                        d={`M${cx + 2} ${y + 17} Q${cx - 7} ${y + 12} ${cx - 8} ${y + 18} Q${cx - 3} ${y + 20} ${cx + 2} ${y + 17} Z`}
                        fill="#22c55e"
                      />
                      <path
                        d={`M${cx + 2} ${y + 14} Q${cx + 11} ${y + 9} ${cx + 12} ${y + 15} Q${cx + 7} ${y + 17} ${cx + 2} ${y + 14} Z`}
                        fill="#16a34a"
                      />
                      <path
                        d={`M${cx + 2} ${y + 10} Q${cx - 3} ${y + 4} ${cx + 2} ${y + 4} Q${cx + 7} ${y + 4} ${cx + 2} ${y + 10} Z`}
                        fill="#22c55e"
                      />
                      <circle cx={cx - 3} cy={y + 16} r="2.2" fill="#ef4444" />
                      <circle cx={cx + 7} cy={y + 13} r="2.1" fill="#ef4444" />

                      {/* Cảm biến độ ẩm đất điện dung v1.2 to hơn + bấm để xem thông tin */}
                      {hasSensor && (
                        <g
                          onClick={() =>
                            onSelectSensor({
                              kind: "soil",
                              index: sIdx as 0 | 1 | 2 | 3,
                              row: spec.id as 2 | 3,
                              pot: (potIdx + 1) as 1 | 3,
                            })
                          }
                          className="cursor-pointer group outline-none"
                          role="button"
                          tabIndex={0}
                          aria-label={`Xem thông tin cảm biến độ ẩm đất Chậu ${potCode}`}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              onSelectSensor({
                                kind: "soil",
                                index: sIdx as 0 | 1 | 2 | 3,
                                row: spec.id as 2 | 3,
                                pot: (potIdx + 1) as 1 | 3,
                              });
                            }
                          }}
                        >
                          <title>{`Cảm biến đất S${sIdx + 1} • Chậu ${potCode} (${moisture !== null ? `${moisture.toFixed(1)}%` : "—"}) — bấm để xem chi tiết`}</title>
                          {/* Vùng bấm mở rộng cho dễ click */}
                          <rect x={cx + 9} y={y + 1} width="20" height="26" rx="4" fill="transparent" />
                          {/* Vòng sáng hover */}
                          <rect
                            x={cx + 11.5}
                            y={y + 3.5}
                            width="15"
                            height="21"
                            rx="3"
                            fill="#10b981"
                            opacity="0"
                            className="group-hover:opacity-20 transition-opacity"
                          />
                          {/* Giắc cắm 3 chân & thân mạch xanh lá */}
                          <rect x={cx + 15.5} y={y + 4.5} width="7" height="4" rx="1" fill="#0f172a" />
                          <rect
                            x={cx + 14}
                            y={y + 8}
                            width="10"
                            height="16"
                            rx="1.8"
                            fill="#10b981"
                            stroke="#065f46"
                            strokeWidth="1"
                            className="group-hover:stroke-emerald-950 transition-colors"
                          />
                          {/* Vạch điện dung vàng + đèn LED */}
                          <line x1={cx + 17.5} y1={y + 15} x2={cx + 17.5} y2={y + 22.5} stroke="#fef08a" strokeWidth="1.3" />
                          <line x1={cx + 20.5} y1={y + 15} x2={cx + 20.5} y2={y + 22.5} stroke="#fef08a" strokeWidth="1.3" />
                          <circle cx={cx + 19} cy={y + 11.5} r="1.4" fill="#fef08a" />
                        </g>
                      )}

                      {/* Lớp đất mặt trong chậu */}
                      <rect x={cx - 24} y={y + 22.5} width="48" height="3.5" rx="1.5" fill={soilColor} />

                      {/* Tất cả 12 chậu dùng cùng kiểu & màu đồng nhất */}
                      <polygon
                        points={`${cx - 24},${y + 29} ${cx + 24},${y + 29} ${cx + 19},${y + 52} ${cx - 19},${y + 52}`}
                        fill={isFlowing ? "#ecfeff" : "#fdf6ee"}
                        stroke={isFlowing ? "#0ea5e9" : "#d6a684"}
                        strokeWidth="1.3"
                      />
                      <rect
                        x={cx - 26}
                        y={y + 24.5}
                        width="52"
                        height="4.5"
                        rx="2"
                        fill={isFlowing ? "#0284c7" : "#c26d45"}
                      />

                      {/* Khay hứng nước dưới đáy chậu (dành riêng cho Hàng A) */}
                      {spec.id === 1 && (
                        <g>
                          <title>{`Khay hứng nước đáy chậu ${potCode}`}</title>
                          {/* Thân khay hứng nước */}
                          <path
                            d={`M ${cx - 23} ${y + 52} L ${cx - 20} ${y + 56.5} Q ${cx - 19} ${y + 57.5} ${cx - 17} ${y + 57.5} L ${cx + 17} ${y + 57.5} Q ${cx + 19} ${y + 57.5} ${cx + 20} ${y + 56.5} L ${cx + 23} ${y + 52} Z`}
                            fill={isFlowing ? "#bae6fd" : "#fae8d4"}
                            stroke={isFlowing ? "#0284c7" : "#c26d45"}
                            strokeWidth="1.2"
                          />
                          {/* Vành gờ miệng khay */}
                          <rect
                            x={cx - 24}
                            y={y + 51}
                            width="48"
                            height="2.4"
                            rx="1.2"
                            fill={isFlowing ? "#0284c7" : "#c26d45"}
                          />
                          {/* Nước đọng trong khay khi đang tưới */}
                          {isFlowing && (
                            <rect
                              x={cx - 17}
                              y={y + 54}
                              width="34"
                              height="2"
                              rx="0.8"
                              fill="#0ea5e9"
                            />
                          )}
                        </g>
                      )}

                      <text x={cx} y={y + 39} textAnchor="middle" className="fill-slate-700 text-[9.5px] font-extrabold">
                        {potCode}
                      </text>
                      <text
                        x={cx}
                        y={y + 49}
                        textAnchor="middle"
                        className={`text-[9.5px] font-extrabold tabular-nums ${
                          hasSensor ? "fill-emerald-700" : "fill-slate-600"
                        }`}
                      >
                        {hasSensor ? (moisture !== null ? `${moisture.toFixed(0)}%` : "—%") : "•"}
                      </text>
                    </g>
                  );
                })}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
