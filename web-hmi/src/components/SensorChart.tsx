import React, { useMemo, useState } from "react";
import { Maximize2 } from "lucide-react";
import type { SystemConfig, TelemetrySample } from "../types";

export type SensorChartMetric = "soil" | "climate" | "water";

interface SensorChartProps {
  samples: TelemetrySample[];
  config: SystemConfig;
  onExpand?: (metric: SensorChartMetric) => void;
}

export default function SensorChart({ samples, config, onExpand }: SensorChartProps) {
  const [metric, setMetric] = useState<SensorChartMetric>("soil");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const points = useMemo(() => {
    const toMs = (ts: string) => {
      const hasTz = /[zZ]|[+-]\d{2}:\d{2}$/.test(ts);
      return Date.parse(hasTz ? ts : `${ts}Z`) || 0;
    };
    const sorted = [...samples].sort((a, b) => toMs(a.recorded_at) - toMs(b.recorded_at));
    return sorted.slice(-48).map((s) => {
      const [s1, s2, s3, s4] = s.soil_pct;
      const h2 = s1 !== null && s2 !== null ? (s1 + s2) / 2 : s1 ?? s2 ?? null;
      const h3 = s3 !== null && s4 !== null ? (s3 + s4) / 2 : s3 ?? s4 ?? null;
      return {
        time: new Date(s.recorded_at).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
        h2,
        h3,
        temp: s.temp_c,
        rh: s.rh_pct,
        vpd: s.vpd_kpa,
        r1: s.rows[0]?.daily_l ?? 0,
        r2: s.rows[1]?.daily_l ?? 0,
        r3: s.rows[2]?.daily_l ?? 0,
      };
    });
  }, [samples]);

  const width = 760;
  const height = 220;
  const left = 42;
  const right = 18;
  const top = 18;
  const bottom = 28;

  const maxY = useMemo(() => {
    if (metric === "water") {
      const vals = points.flatMap((p) => [p.r1, p.r2, p.r3]);
      return Math.max(5, Math.ceil(Math.max(...vals, 1) * 1.2));
    }
    return 100;
  }, [metric, points]);

  const x = (i: number) => left + (i * (width - left - right)) / Math.max(points.length - 1, 1);
  const y = (v: number) => top + ((maxY - Math.max(0, Math.min(maxY, v))) * (height - top - bottom)) / maxY;

  const buildPath = (getter: (p: (typeof points)[number]) => number | null) =>
    points
      .map((p, i) => {
        const val = getter(p);
        if (val === null) return null;
        const prev = i > 0 ? getter(points[i - 1]) : null;
        return `${i === 0 || prev === null ? "M" : "L"}${x(i).toFixed(1)} ${y(val).toFixed(1)}`;
      })
      .filter(Boolean)
      .join(" ");

  const activePoint = hoverIdx !== null && points[hoverIdx] ? points[hoverIdx] : null;
  const gridTicks = metric === "water" ? [0, maxY * 0.25, maxY * 0.5, maxY * 0.75, maxY] : [0, 25, 50, 75, 100];

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-4 sm:p-5 shadow-xs transition-colors">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div>
          <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">Biểu đồ diễn biến cảm biến &amp; nước tưới</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">Di chuột lên biểu đồ để xem giá trị chi tiết tại từng mốc thời gian</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs font-semibold">
            {[
              { id: "soil" as const, label: "Độ ẩm đất (%)" },
              { id: "climate" as const, label: "Không khí & Bốc hơi" },
              { id: "water" as const, label: "Nước theo hàng (L)" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMetric(tab.id)}
                className={`px-3 py-1.5 rounded-lg transition-colors ${
                  metric === tab.id
                    ? "bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-400 shadow-xs font-bold"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {onExpand && (
            <button
              type="button"
              onClick={() => onExpand(metric)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 text-xs font-bold transition-all shadow-xs"
              title="Phóng to biểu đồ xem toàn màn hình và đầy đủ tất cả thông số"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Phóng to chi tiết</span>
            </button>
          )}
        </div>
      </div>

      {points.length === 0 ? (
        <div className="h-52 flex items-center justify-center text-sm text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
          Chưa có chuỗi dữ liệu lịch sử để vẽ biểu đồ.
        </div>
      ) : (
        <>
          <div className="w-full overflow-hidden">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="w-full h-auto cursor-crosshair select-none"
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const mx = ((e.clientX - rect.left) / rect.width) * width;
                if (mx >= left && mx <= width - right && points.length > 1) {
                  const idx = Math.round(((mx - left) / (width - left - right)) * (points.length - 1));
                  setHoverIdx(Math.max(0, Math.min(points.length - 1, idx)));
                }
              }}
              onMouseLeave={() => setHoverIdx(null)}
            >
              {/* Vùng tối ưu độ ẩm đất Hàng 2 */}
              {metric === "soil" && (
                <rect
                  x={left}
                  y={y(config.high[0])}
                  width={width - left - right}
                  height={Math.max(0, y(config.low[0]) - y(config.high[0]))}
                  fill="#10b981"
                  opacity="0.08"
                />
              )}

              {/* Lưới ngang */}
              {gridTicks.map((tick, idx) => (
                <g key={idx}>
                  <line x1={left} y1={y(tick)} x2={width - right} y2={y(tick)} stroke="#e2e8f0" strokeDasharray="3 4" />
                  <text x={left - 8} y={y(tick) + 3.5} textAnchor="end" className="fill-slate-400 text-[10px] tabular-nums">
                    {metric === "water" ? tick.toFixed(1) : tick}
                  </text>
                </g>
              ))}

              {/* Nhãn trục X */}
              {points.map((p, i) => {
                const step = Math.max(1, Math.floor(points.length / 6));
                if (i % step !== 0 && i !== points.length - 1) return null;
                return (
                  <text key={i} x={x(i)} y={height - 6} textAnchor="middle" className="fill-slate-400 text-[10px] tabular-nums">
                    {p.time}
                  </text>
                );
              })}

              {/* Đường vẽ theo tab */}
              {metric === "soil" && (
                <>
                  <path d={buildPath((p) => p.h2)} fill="none" stroke="#d97706" strokeWidth="2.4" strokeLinecap="round" />
                  <path d={buildPath((p) => p.h3)} fill="none" stroke="#059669" strokeWidth="2.4" strokeLinecap="round" />
                </>
              )}

              {metric === "climate" && (
                <>
                  <path d={buildPath((p) => p.temp)} fill="none" stroke="#e11d48" strokeWidth="2.2" strokeLinecap="round" />
                  <path d={buildPath((p) => p.rh)} fill="none" stroke="#0284c7" strokeWidth="2.2" strokeLinecap="round" />
                  <path
                    d={buildPath((p) => (p.vpd !== null ? p.vpd * 20 : null))}
                    fill="none"
                    stroke="#7c3aed"
                    strokeWidth="2"
                    strokeDasharray="4 3"
                  />
                </>
              )}

              {metric === "water" && (
                <>
                  <path d={buildPath((p) => p.r1)} fill="none" stroke="#d97706" strokeWidth="2.2" />
                  <path d={buildPath((p) => p.r2)} fill="none" stroke="#059669" strokeWidth="2.2" />
                  <path d={buildPath((p) => p.r3)} fill="none" stroke="#0284c7" strokeWidth="2.2" />
                </>
              )}

              {/* Đường dóng hover */}
              {hoverIdx !== null && (
                <line x1={x(hoverIdx)} y1={top} x2={x(hoverIdx)} y2={height - bottom} stroke="#94a3b8" strokeDasharray="3 3" />
              )}
            </svg>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-4">
              {metric === "soil" && (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-0.5 bg-amber-600" /> TB Hàng B ({config.low[0]}–{config.high[0]}%)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-0.5 bg-emerald-600" /> TB Hàng C ({config.low[1]}–{config.high[1]}%)
                  </span>
                </>
              )}
              {metric === "climate" && (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-0.5 bg-rose-600" /> Nhiệt độ (°C)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-0.5 bg-sky-600" /> Độ ẩm không khí (%)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-0.5 bg-violet-600" /> Nhu cầu bốc hơi (×20)
                  </span>
                </>
              )}
              {metric === "water" && (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-0.5 bg-amber-600" /> Hàng A (Hẹn giờ)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-0.5 bg-emerald-600" /> Hàng B (Độ ẩm đất)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-0.5 bg-sky-600" /> Hàng C (Đa cảm biến)
                  </span>
                </>
              )}
            </div>

            {activePoint && (
              <div className="font-semibold text-slate-800 bg-slate-100 px-2.5 py-1 rounded-lg tabular-nums">
                {activePoint.time} •{" "}
                {metric === "soil" &&
                  `Hàng B: ${activePoint.h2?.toFixed(1) ?? "—"}% | Hàng C: ${activePoint.h3?.toFixed(1) ?? "—"}%`}
                {metric === "climate" &&
                  `${activePoint.temp?.toFixed(1) ?? "—"}°C | Độ ẩm: ${activePoint.rh?.toFixed(0) ?? "—"}% | Bốc hơi: ${activePoint.vpd?.toFixed(2) ?? "—"} kPa`}
                {metric === "water" &&
                  `A: ${activePoint.r1.toFixed(2)}L | B: ${activePoint.r2.toFixed(2)}L | C: ${activePoint.r3.toFixed(2)}L`}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
