import React, { useId, useMemo, useState, useEffect } from "react";
import {
  X,
  Maximize2,
  Download,
  Droplets,
  Thermometer,
  Waves,
  Power,
  Check,
  Table,
  TrendingUp,
  Clock,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  Gauge,
  Sparkles,
  SlidersHorizontal,
} from "lucide-react";
import type { SystemConfig, TelemetrySample } from "../types";
import { formatRowName } from "../types";
import { useThemeLanguage } from "../context/ThemeLanguageContext";
import type { BackendApi } from "../services/api";

export type ChartMetric = "soil" | "climate" | "water" | "pump";
type TimeRange = "1h" | "3h" | "6h" | "12h" | "24h" | "all";

interface DetailedChartModalProps {
  open: boolean;
  onClose: () => void;
  initialMetric?: ChartMetric;
  samples: TelemetrySample[];
  config: SystemConfig;
  deviceId?: string;
  api?: BackendApi;
}

export default function DetailedChartModal({
  open,
  onClose,
  initialMetric = "soil",
  samples,
  config,
  deviceId = "stm32_01",
  api,
}: DetailedChartModalProps) {
  const { theme, t } = useThemeLanguage();
  const isDark = theme === "dark";
  const gradId = useId();

  const [metric, setMetric] = useState<ChartMetric>(initialMetric);
  const [timeRange, setTimeRange] = useState<TimeRange>("all");
  const [historySamples, setHistorySamples] = useState<TelemetrySample[] | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);

  // Khi thay đổi timeRange, nếu là khoảng thời gian (1h, 3h, 6h, 12h, 24h) và có api -> fetch lịch sử từ backend
  useEffect(() => {
    if (!open) return;
    if (timeRange === "all" || !api) {
      setHistorySamples(null);
      return;
    }
    const hoursMap: Record<TimeRange, number> = {
      "1h": 1,
      "3h": 3,
      "6h": 6,
      "12h": 12,
      "24h": 24,
      all: 0,
    };
    const hours = hoursMap[timeRange];
    if (!hours) return;

    let cancelled = false;
    setLoadingHistory(true);
    api
      .getHistory(deviceId, 300, hours)
      .then((data) => {
        if (!cancelled) {
          setHistorySamples(data);
        }
      })
      .catch((err) => {
        console.warn("Lỗi tải lịch sử biểu đồ:", err);
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingHistory(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open, timeRange, deviceId, api]);

  // Visibility toggles cho các đường dữ liệu
  const [seriesToggles, setSeriesToggles] = useState<Record<string, boolean>>({
    // Soil
    tbB: true,
    b1: true,
    b3: true,
    tbC: true,
    c1: true,
    c3: true,
    thresholds: true,
    // Climate
    temp: true,
    rh: true,
    vpd: true,
    vpdHot: true,
    dewPoint: false,
    // Water
    r1: true,
    r2: true,
    r3: true,
    total: true,
    // Pump
    pump: true,
    v1: true,
    v2: true,
    v3: true,
    tank: true,
  });

  // Khi modal mở với initialMetric mới thì cập nhật tab tương ứng
  useEffect(() => {
    if (open) {
      setMetric(initialMetric);
      setHoverIdx(null);
    }
  }, [open, initialMetric]);

  // Phím ESC để đóng modal
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  const toggleSeries = (key: string) => {
    setSeriesToggles((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const activeSamples = historySamples ?? samples;

  // Chuẩn hóa và lọc dữ liệu mẫu
  const allPoints = useMemo(() => {
    const toMs = (ts: string) => {
      const hasTz = /[zZ]|[+-]\d{2}:\d{2}$/.test(ts);
      return Date.parse(hasTz ? ts : `${ts}Z`) || 0;
    };

    const sorted = [...activeSamples].sort((a, b) => toMs(a.recorded_at) - toMs(b.recorded_at));
    const spanMs =
      sorted.length >= 2
        ? toMs(sorted[sorted.length - 1].recorded_at) - toMs(sorted[0].recorded_at)
        : 0;
    const showSeconds = spanMs > 0 && spanMs < 15 * 60 * 1000;
    const showDate = spanMs > 24 * 3600 * 1000;

    return sorted.map((s) => {
      const ms = toMs(s.recorded_at);
      const d = new Date(ms || Date.now());
      const timeStr = showSeconds
        ? d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
        : showDate
        ? `${d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" })} ${d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}`
        : d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
      const fullTimeStr = `${d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })} • ${d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" })}`;

      const [s1, s2, s3, s4] = s.soil_pct;
      const h2 = s1 !== null && s2 !== null ? (s1 + s2) / 2 : s1 ?? s2 ?? null;
      const h3 = s3 !== null && s4 !== null ? (s3 + s4) / 2 : s3 ?? s4 ?? null;

      // Ước tính điểm sương Magnus approximation
      const dewPoint =
        s.temp_c != null && s.rh_pct != null
          ? Number((s.temp_c - (100 - s.rh_pct) / 5).toFixed(1))
          : null;

      const r1 = s.rows[0]?.daily_l ?? 0;
      const r2 = s.rows[1]?.daily_l ?? 0;
      const r3 = s.rows[2]?.daily_l ?? 0;
      const totalWater = Number((r1 + r2 + r3).toFixed(2));

      return {
        ms,
        time: timeStr,
        fullTime: fullTimeStr,
        s1,
        s2,
        s3,
        s4,
        h2,
        h3,
        temp: s.temp_c,
        rh: s.rh_pct,
        vpd: s.vpd_kpa,
        dewPoint,
        r1,
        r2,
        r3,
        totalWater,
        v1: s.rows[0]?.valve ?? false,
        v2: s.rows[1]?.valve ?? false,
        v3: s.rows[2]?.valve ?? false,
        flow1: s.rows[0]?.flow_lpm ?? null,
        flow2: s.rows[1]?.flow_lpm ?? null,
        flow3: s.rows[2]?.flow_lpm ?? null,
        pump: s.pump_on,
        tank: s.tank_ok,
        rssi: s.rssi_dbm,
      };
    });
  }, [activeSamples]);

  // Lọc theo khoảng thời gian
  const points = useMemo(() => {
    if (allPoints.length === 0) return [];
    if (historySamples || timeRange === "all") return allPoints;

    const lastMs = allPoints[allPoints.length - 1]?.ms || Date.now();
    const hours =
      timeRange === "1h" ? 1 : timeRange === "3h" ? 3 : timeRange === "6h" ? 6 : timeRange === "12h" ? 12 : 24;
    const cutoff = lastMs - hours * 3600_000;

    const filtered = allPoints.filter((p) => p.ms >= cutoff);
    // Nếu lọc quá ít do interval gửi mẫu thưa, lấy tối thiểu 10 mẫu gần nhất
    if (filtered.length < 6 && allPoints.length >= 6) {
      return allPoints.slice(-12);
    }
    return filtered;
  }, [allPoints, timeRange, historySamples]);

  // Thống kê tóm tắt (Min, Max, Avg, Latest)
  const stats = useMemo(() => {
    const calc = (vals: (number | null)[]) => {
      const valid = vals.filter((v): v is number => v !== null && !isNaN(v));
      if (valid.length === 0) return { min: 0, max: 0, avg: 0, latest: 0, count: 0 };
      const min = Math.min(...valid);
      const max = Math.max(...valid);
      const sum = valid.reduce((acc, v) => acc + v, 0);
      const avg = sum / valid.length;
      const latest = valid[valid.length - 1];
      return { min, max, avg, latest, count: valid.length };
    };

    return {
      h2: calc(points.map((p) => p.h2)),
      h3: calc(points.map((p) => p.h3)),
      s1: calc(points.map((p) => p.s1)),
      s2: calc(points.map((p) => p.s2)),
      s3: calc(points.map((p) => p.s3)),
      s4: calc(points.map((p) => p.s4)),
      temp: calc(points.map((p) => p.temp)),
      rh: calc(points.map((p) => p.rh)),
      vpd: calc(points.map((p) => p.vpd)),
      dewPoint: calc(points.map((p) => p.dewPoint)),
      r1: calc(points.map((p) => p.r1)),
      r2: calc(points.map((p) => p.r2)),
      r3: calc(points.map((p) => p.r3)),
      totalWater: calc(points.map((p) => p.totalWater)),
      pumpCycles: points.filter((p, i) => p.pump && (i === 0 || !points[i - 1].pump)).length,
    };
  }, [points]);

  // Tọa độ và Thang đo SVG
  const width = 960;
  const height = 340;
  const left = 52;
  const right = metric === "climate" ? 54 : 24;
  const top = 22;
  const bottom = 32;

  // Max Y cho trục chính
  const maxY = useMemo(() => {
    if (metric === "water") {
      const maxL = Math.max(...points.map((p) => Math.max(p.r1, p.r2, p.r3, p.totalWater)), 1);
      return Math.max(4, Math.ceil(maxL * 1.2));
    }
    if (metric === "pump") {
      return 1;
    }
    return 100; // Độ ẩm % hoặc thang nhiệt độ 0-100%
  }, [metric, points]);

  // Max Y cho trục phụ (VPD bên phải của Climate tab)
  const maxVpdY = useMemo(() => {
    const maxVal = Math.max(...points.map((p) => p.vpd ?? 0), config.vpdHot, 1.5);
    return Math.max(2.5, Number((Math.ceil(maxVal * 1.25 * 2) / 2).toFixed(1)));
  }, [points, config.vpdHot]);

  const x = (i: number) => left + (i * (width - left - right)) / Math.max(points.length - 1, 1);
  const y = (v: number) => top + ((maxY - Math.max(0, Math.min(maxY, v))) * (height - top - bottom)) / maxY;
  const yVpd = (v: number) => top + ((maxVpdY - Math.max(0, Math.min(maxVpdY, v))) * (height - top - bottom)) / maxVpdY;

  // Xây dựng chuỗi path cho SVG line
  const buildPath = (getter: (p: (typeof points)[number]) => number | null, useVpdScale = false) => {
    const fnY = useVpdScale ? yVpd : y;
    return points
      .map((p, i) => {
        const val = getter(p);
        if (val === null) return null;
        const prev = i > 0 ? getter(points[i - 1]) : null;
        return `${i === 0 || prev === null ? "M" : "L"}${x(i).toFixed(1)} ${fnY(val).toFixed(1)}`;
      })
      .filter(Boolean)
      .join(" ");
  };

  // Xây dựng path area fill (vùng phủ dưới đường đồ thị)
  const buildAreaPath = (getter: (p: (typeof points)[number]) => number | null, useVpdScale = false) => {
    const fnY = useVpdScale ? yVpd : y;
    const baseLineY = height - bottom;
    const valid = points
      .map((p, i) => {
        const val = getter(p);
        return val != null ? { x: x(i), y: fnY(val) } : null;
      })
      .filter((p): p is { x: number; y: number } => p !== null);

    if (valid.length < 2) return "";
    const first = valid[0];
    const last = valid[valid.length - 1];
    const lineParts = valid.map((pt, i) => `${i === 0 ? "M" : "L"}${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(" ");
    return `${lineParts} L${last.x.toFixed(1)} ${baseLineY} L${first.x.toFixed(1)} ${baseLineY} Z`;
  };

  const activePoint = hoverIdx !== null && points[hoverIdx] ? points[hoverIdx] : null;

  // Lưới giá trị trục Y
  const gridTicks = useMemo(() => {
    if (metric === "pump") return [0, 1];
    if (metric === "water") {
      return [0, maxY * 0.25, maxY * 0.5, maxY * 0.75, maxY];
    }
    return [0, 25, 50, 75, 100];
  }, [metric, maxY]);

  // Trục phụ VPD bên phải
  const vpdTicks = useMemo(() => {
    return [0, maxVpdY * 0.25, maxVpdY * 0.5, maxVpdY * 0.75, maxVpdY];
  }, [maxVpdY]);

  // Xuất file CSV dữ liệu đang xem
  const handleExportCsv = () => {
    const headers = [
      "Thời gian",
      "Nhiệt độ (°C)",
      "Độ ẩm KK (%)",
      "Bốc hơi VPD (kPa)",
      "Điểm sương (°C)",
      "Độ ẩm Đất TB B (%)",
      "Độ ẩm Chậu B1 (%)",
      "Độ ẩm Chậu B3 (%)",
      "Độ ẩm Đất TB C (%)",
      "Độ ẩm Chậu C1 (%)",
      "Độ ẩm Chậu C3 (%)",
      "Nước Hàng A (L)",
      "Nước Hàng B (L)",
      "Nước Hàng C (L)",
      "Tổng Nước (L)",
      "Bơm 12V",
      "Van A",
      "Van B",
      "Van C",
      "Phao Bồn",
    ];

    const rows = points.map((p) => [
      `"${p.fullTime}"`,
      p.temp ?? "",
      p.rh ?? "",
      p.vpd ?? "",
      p.dewPoint ?? "",
      p.h2 != null ? p.h2.toFixed(1) : "",
      p.s1 != null ? p.s1.toFixed(1) : "",
      p.s2 != null ? p.s2.toFixed(1) : "",
      p.h3 != null ? p.h3.toFixed(1) : "",
      p.s3 != null ? p.s3.toFixed(1) : "",
      p.s4 != null ? p.s4.toFixed(1) : "",
      p.r1.toFixed(2),
      p.r2.toFixed(2),
      p.r3.toFixed(2),
      p.totalWater.toFixed(2),
      p.pump ? "BẬT" : "TẮT",
      p.v1 ? "MỞ" : "ĐÓNG",
      p.v2 ? "MỞ" : "ĐÓNG",
      p.v3 ? "MỞ" : "ĐÓNG",
      p.tank === null ? "—" : p.tank ? "ĐẦY" : "CẠN",
    ]);

    const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join("\r\n");
    const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `bieudo_chitiet_${metric}_${deviceId}_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 md:p-6 overflow-y-auto animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-6xl max-h-[96dvh] flex flex-col bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100">
        {/* HEADER MODAL */}
        <div className="px-4 sm:px-6 py-4 bg-slate-50/90 dark:bg-slate-800/90 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div
              className={`p-2.5 rounded-2xl ${
                metric === "soil"
                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300"
                  : metric === "climate"
                    ? "bg-amber-100 text-amber-700 dark:bg-amber-950/80 dark:text-amber-300"
                    : metric === "water"
                      ? "bg-sky-100 text-sky-700 dark:bg-sky-950/80 dark:text-sky-300"
                      : "bg-purple-100 text-purple-700 dark:bg-purple-950/80 dark:text-purple-300"
              }`}
            >
              {metric === "soil" ? (
                <Droplets className="w-6 h-6" />
              ) : metric === "climate" ? (
                <Thermometer className="w-6 h-6" />
              ) : metric === "water" ? (
                <Waves className="w-6 h-6" />
              ) : (
                <Power className="w-6 h-6" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black tracking-tight text-slate-900 dark:text-white">
                  {metric === "soil" && "Chi tiết Biểu đồ Độ ẩm đất & Ngưỡng tưới"}
                  {metric === "climate" && "Chi tiết Biểu đồ Không khí, Nhiệt độ & Bốc hơi (VPD)"}
                  {metric === "water" && "Chi tiết Biểu đồ Nước tưới & Lưu lượng theo Hàng"}
                  {metric === "pump" && "Chi tiết Chu kỳ Bơm, Van & Thiết bị"}
                </h2>
                <span className="hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                  {loadingHistory && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping inline-block" />}
                  {loadingHistory ? "Đang tải lịch sử..." : `${points.length} điểm dữ liệu`}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Di chuột hoặc chạm lên biểu đồ để soi từng mốc thời gian • Bật/tắt đường thông số tùy ý bên dưới
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={points.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-bold transition-colors shadow-xs"
              title="Xuất bảng dữ liệu hiện tại ra file CSV"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600" />
              <span className="hidden sm:inline">Xuất CSV</span>
            </button>

            <button
              type="button"
              onClick={() => setShowTable((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors shadow-xs ${
                showTable
                  ? "bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900"
                  : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"
              }`}
              title="Mở bảng số liệu chi tiết"
            >
              <Table className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{showTable ? "Ẩn bảng số liệu" : "Xem bảng số liệu"}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400 text-slate-400 border border-slate-200 dark:border-slate-700 transition-colors shadow-xs"
              title="Đóng (Esc)"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* CONTROLS BAR: TAB SELECTOR + TIME RANGE */}
        <div className="px-4 sm:px-6 py-2.5 bg-slate-100/70 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0 text-xs">
          {/* TABS CHỌN NHÓM THÔNG SỐ */}
          <div className="inline-flex rounded-xl bg-white dark:bg-slate-900 p-1 border border-slate-200 dark:border-slate-800 shadow-xs font-semibold">
            {[
              { id: "soil" as const, label: "Độ ẩm đất (%)", icon: Droplets, color: "text-emerald-600" },
              { id: "climate" as const, label: "Không khí & VPD", icon: Thermometer, color: "text-amber-600" },
              { id: "water" as const, label: "Nước theo hàng (L)", icon: Waves, color: "text-sky-600" },
              { id: "pump" as const, label: "Bơm & Thiết bị", icon: Power, color: "text-purple-600" },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = metric === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setMetric(tab.id);
                    setHoverIdx(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all ${
                    active
                      ? "bg-slate-900 text-white dark:bg-emerald-500 dark:text-slate-950 shadow-xs font-extrabold"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${active ? "text-white dark:text-slate-950" : tab.color}`} />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* BỘ LỌC THỜI GIAN */}
          <div className="flex items-center gap-1 text-[11px] font-bold">
            <span className="text-slate-400 dark:text-slate-500 mr-1 hidden sm:inline flex items-center gap-1">
              <Clock className="w-3 h-3" /> Khoảng thời gian:
            </span>
            {(
              [
                { id: "1h", label: "1 Giờ" },
                { id: "3h", label: "3 Giờ" },
                { id: "6h", label: "6 Giờ" },
                { id: "12h", label: "12 Giờ" },
                { id: "24h", label: "24 Giờ" },
                { id: "all", label: "Toàn bộ" },
              ] as const
            ).map((rng) => (
              <button
                key={rng.id}
                type="button"
                onClick={() => setTimeRange(rng.id)}
                className={`px-2.5 py-1 rounded-lg transition-colors ${
                  timeRange === rng.id
                    ? "bg-emerald-600 text-white font-extrabold shadow-xs"
                    : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700"
                }`}
              >
                {rng.label}
              </button>
            ))}
          </div>
        </div>

        {/* NỘI DUNG CHÍNH (SCROLLABLE NẾU MÀN HÌNH NHỎ) */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {/* THẺ TÓM TẮT THỐNG KÊ (KPIs STRIP) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {metric === "soil" && (
              <>
                <div className="p-3 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/60">
                  <div className="text-[11px] font-bold text-amber-800 dark:text-amber-300 flex items-center justify-between">
                    <span>TB Hàng B (Hiện tại)</span>
                    <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-200/60 dark:bg-amber-900/60 font-mono">
                      Ngưỡng {config.low[0]}–{config.high[0]}%
                    </span>
                  </div>
                  <div className="text-xl sm:text-2xl font-black text-amber-700 dark:text-amber-400 mt-1">
                    {stats.h2.latest ? `${stats.h2.latest.toFixed(1)}%` : "—"}
                  </div>
                  <div className="text-[10px] text-amber-600/90 dark:text-amber-400/80 mt-1 flex justify-between font-medium">
                    <span>Min: {stats.h2.min.toFixed(1)}%</span>
                    <span>Max: {stats.h2.max.toFixed(1)}%</span>
                    <span>TB: {stats.h2.avg.toFixed(1)}%</span>
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/60">
                  <div className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300 flex items-center justify-between">
                    <span>TB Hàng C (Hiện tại)</span>
                    <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-200/60 dark:bg-emerald-900/60 font-mono">
                      Ngưỡng {config.low[1]}–{config.high[1]}%
                    </span>
                  </div>
                  <div className="text-xl sm:text-2xl font-black text-emerald-700 dark:text-emerald-400 mt-1">
                    {stats.h3.latest ? `${stats.h3.latest.toFixed(1)}%` : "—"}
                  </div>
                  <div className="text-[10px] text-emerald-600/90 dark:text-emerald-400/80 mt-1 flex justify-between font-medium">
                    <span>Min: {stats.h3.min.toFixed(1)}%</span>
                    <span>Max: {stats.h3.max.toFixed(1)}%</span>
                    <span>TB: {stats.h3.avg.toFixed(1)}%</span>
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                  <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">Chi tiết Hàng B (4 chậu)</div>
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-200 mt-2 space-y-0.5 tabular-nums">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Chậu B-1:</span>
                      <span className="text-amber-700 dark:text-amber-400">{stats.s1.latest ? `${stats.s1.latest.toFixed(1)}%` : "—"}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Chậu B-3:</span>
                      <span className="text-amber-700 dark:text-amber-400">{stats.s2.latest ? `${stats.s2.latest.toFixed(1)}%` : "—"}</span>
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                  <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">Chi tiết Hàng C (4 chậu)</div>
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-200 mt-2 space-y-0.5 tabular-nums">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Chậu C-1:</span>
                      <span className="text-emerald-700 dark:text-emerald-400">{stats.s3.latest ? `${stats.s3.latest.toFixed(1)}%` : "—"}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Chậu C-3:</span>
                      <span className="text-emerald-700 dark:text-emerald-400">{stats.s4.latest ? `${stats.s4.latest.toFixed(1)}%` : "—"}</span>
                    </div>
                  </div>
                </div>
              </>
            )}

            {metric === "climate" && (
              <>
                <div className="p-3 rounded-2xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-900/60">
                  <div className="text-[11px] font-bold text-rose-800 dark:text-rose-300 flex items-center justify-between">
                    <span>Nhiệt độ không khí</span>
                    <span className="text-xs">🌡️</span>
                  </div>
                  <div className="text-xl sm:text-2xl font-black text-rose-700 dark:text-rose-400 mt-1">
                    {stats.temp.latest ? `${stats.temp.latest.toFixed(1)} °C` : "—"}
                  </div>
                  <div className="text-[10px] text-rose-600/90 dark:text-rose-400/80 mt-1 flex justify-between font-medium">
                    <span>Min: {stats.temp.min.toFixed(1)}°C</span>
                    <span>Max: {stats.temp.max.toFixed(1)}°C</span>
                    <span>TB: {stats.temp.avg.toFixed(1)}°C</span>
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-900/60">
                  <div className="text-[11px] font-bold text-sky-800 dark:text-sky-300 flex items-center justify-between">
                    <span>Độ ẩm không khí</span>
                    <span className="text-xs">💧</span>
                  </div>
                  <div className="text-xl sm:text-2xl font-black text-sky-700 dark:text-sky-400 mt-1">
                    {stats.rh.latest ? `${stats.rh.latest.toFixed(1)} %` : "—"}
                  </div>
                  <div className="text-[10px] text-sky-600/90 dark:text-sky-400/80 mt-1 flex justify-between font-medium">
                    <span>Min: {stats.rh.min.toFixed(0)}%</span>
                    <span>Max: {stats.rh.max.toFixed(0)}%</span>
                    <span>TB: {stats.rh.avg.toFixed(0)}%</span>
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-purple-50/70 dark:bg-purple-950/30 border border-purple-200/80 dark:border-purple-900/60">
                  <div className="text-[11px] font-bold text-purple-800 dark:text-purple-300 flex items-center justify-between">
                    <span>Nhu cầu bốc hơi (VPD)</span>
                    <span className="text-[10px] px-1.5 py-0.2 rounded bg-purple-200/60 dark:bg-purple-900/60 font-mono">
                      Ngưỡng ≥{config.vpdHot} kPa
                    </span>
                  </div>
                  <div className="text-xl sm:text-2xl font-black text-purple-700 dark:text-purple-400 mt-1">
                    {stats.vpd.latest ? `${stats.vpd.latest.toFixed(2)} kPa` : "—"}
                  </div>
                  <div className="text-[10px] text-purple-600/90 dark:text-purple-400/80 mt-1 flex justify-between font-medium">
                    <span>Min: {stats.vpd.min.toFixed(2)}</span>
                    <span>Max: {stats.vpd.max.toFixed(2)}</span>
                    <span className={stats.vpd.latest >= config.vpdHot ? "font-bold text-amber-600" : ""}>
                      {stats.vpd.latest >= config.vpdHot ? "Bốc hơi cao" : "Bình thường"}
                    </span>
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-900/60">
                  <div className="text-[11px] font-bold text-indigo-800 dark:text-indigo-300">Điểm sương (Dew Point)</div>
                  <div className="text-xl sm:text-2xl font-black text-indigo-700 dark:text-indigo-400 mt-1">
                    {stats.dewPoint.latest ? `${stats.dewPoint.latest.toFixed(1)} °C` : "—"}
                  </div>
                  <div className="text-[10px] text-indigo-600/90 dark:text-indigo-400/80 mt-1 flex justify-between font-medium">
                    <span>Nguy cơ đọng sương: {stats.temp.latest - stats.dewPoint.latest < 2.5 ? "Cao" : "Thấp"}</span>
                    <span>Chênh lệch: {(stats.temp.latest - stats.dewPoint.latest).toFixed(1)}°C</span>
                  </div>
                </div>
              </>
            )}

            {metric === "water" && (
              <>
                <div className="p-3 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/60">
                  <div className="text-[11px] font-bold text-amber-800 dark:text-amber-300">Hàng A (Hẹn giờ)</div>
                  <div className="text-xl sm:text-2xl font-black text-amber-700 dark:text-amber-400 mt-1">
                    {stats.r1.latest.toFixed(2)} Lít
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">Phương pháp đối chứng tiêu chuẩn</div>
                </div>

                <div className="p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/60">
                  <div className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300 flex items-center justify-between">
                    <span>Hàng B (Độ ẩm đất)</span>
                    {stats.r1.latest > 0 && (
                      <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                        Tiết kiệm {(((stats.r1.latest - stats.r2.latest) / stats.r1.latest) * 100).toFixed(1)}%
                      </span>
                    )}
                  </div>
                  <div className="text-xl sm:text-2xl font-black text-emerald-700 dark:text-emerald-400 mt-1">
                    {stats.r2.latest.toFixed(2)} Lít
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">Tự động tưới theo cảm biến đất</div>
                </div>

                <div className="p-3 rounded-2xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-900/60">
                  <div className="text-[11px] font-bold text-sky-800 dark:text-sky-300 flex items-center justify-between">
                    <span>Hàng C (Đa cảm biến)</span>
                    {stats.r1.latest > 0 && (
                      <span className="text-[10px] font-bold text-sky-600 dark:text-sky-400">
                        Tiết kiệm {(((stats.r1.latest - stats.r3.latest) / stats.r1.latest) * 100).toFixed(1)}%
                      </span>
                    )}
                  </div>
                  <div className="text-xl sm:text-2xl font-black text-sky-700 dark:text-sky-400 mt-1">
                    {stats.r3.latest.toFixed(2)} Lít
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">Bù ẩm thông minh theo VPD</div>
                </div>

                <div className="p-3 rounded-2xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-900/60">
                  <div className="text-[11px] font-bold text-blue-800 dark:text-blue-300">Tổng nước 3 hàng</div>
                  <div className="text-xl sm:text-2xl font-black text-blue-700 dark:text-blue-400 mt-1">
                    {stats.totalWater.latest.toFixed(2)} Lít
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">Tích lũy từ đầu ngày hôm nay</div>
                </div>
              </>
            )}

            {metric === "pump" && (
              <>
                <div className="p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/60">
                  <div className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300">Trạng thái Bơm 12V</div>
                  <div className="text-xl sm:text-2xl font-black text-emerald-700 dark:text-emerald-400 mt-1 flex items-center gap-2">
                    <span
                      className={`w-3 h-3 rounded-full ${points[points.length - 1]?.pump ? "bg-emerald-500 animate-ping" : "bg-slate-400"}`}
                    />
                    {points[points.length - 1]?.pump ? "Đang BẬT" : "Đang DỪNG"}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                    Số chu kỳ kích hoạt trong khoảng: {stats.pumpCycles} lần
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-900/60">
                  <div className="text-[11px] font-bold text-sky-800 dark:text-sky-300">Phao bồn nước</div>
                  <div className="text-xl sm:text-2xl font-black text-sky-700 dark:text-sky-400 mt-1">
                    {points[points.length - 1]?.tank === null
                      ? "Chờ tín hiệu"
                      : points[points.length - 1]?.tank
                        ? "Bồn ĐẦY (An toàn)"
                        : "BỒN CẠN (Ngắt bơm)"}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">Bảo vệ chống cháy bơm màng</div>
                </div>

                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                  <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">Trạng thái 3 Van nhánh</div>
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-200 mt-1.5 space-y-1">
                    <div className="flex justify-between">
                      <span>Van A:</span>
                      <span className={points[points.length - 1]?.v1 ? "text-emerald-600" : "text-slate-400"}>
                        {points[points.length - 1]?.v1 ? "MỞ" : "ĐÓNG"}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Van B:</span>
                      <span className={points[points.length - 1]?.v2 ? "text-emerald-600" : "text-slate-400"}>
                        {points[points.length - 1]?.v2 ? "MỞ" : "ĐÓNG"}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                  <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">Trạng thái Van C &amp; Tín hiệu</div>
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-200 mt-1.5 space-y-1">
                    <div className="flex justify-between">
                      <span>Van C:</span>
                      <span className={points[points.length - 1]?.v3 ? "text-emerald-600" : "text-slate-400"}>
                        {points[points.length - 1]?.v3 ? "MỞ" : "ĐÓNG"}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>RSSI Sóng:</span>
                      <span className="text-slate-600 dark:text-slate-300 font-mono">
                        {points[points.length - 1]?.rssi != null ? `${points[points.length - 1].rssi} dBm` : "—"}
                      </span>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* KHUNG BIỂU ĐỒ SVG CHÍNH */}
          <div className="relative rounded-2xl bg-white dark:bg-slate-950 border border-slate-200/90 dark:border-slate-800 p-3 sm:p-4 shadow-inner">
            {points.length === 0 ? (
              <div className="h-72 flex flex-col items-center justify-center text-sm text-slate-400 gap-2">
                <Clock className="w-8 h-8 text-slate-300 animate-pulse" />
                <span>Không có dữ liệu trong khoảng thời gian đã chọn.</span>
              </div>
            ) : (
              <div className="w-full overflow-x-auto">
                <svg
                  viewBox={`0 0 ${width} ${height}`}
                  className="w-full h-auto min-w-[680px] cursor-crosshair select-none"
                  onMouseMove={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const mx = ((e.clientX - rect.left) / rect.width) * width;
                    if (mx >= left && mx <= width - right && points.length > 1) {
                      const idx = Math.round(((mx - left) / (width - left - right)) * (points.length - 1));
                      setHoverIdx(Math.max(0, Math.min(points.length - 1, idx)));
                    }
                  }}
                  onTouchMove={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const touch = e.touches[0];
                    if (touch) {
                      const mx = ((touch.clientX - rect.left) / rect.width) * width;
                      if (mx >= left && mx <= width - right && points.length > 1) {
                        const idx = Math.round(((mx - left) / (width - left - right)) * (points.length - 1));
                        setHoverIdx(Math.max(0, Math.min(points.length - 1, idx)));
                      }
                    }
                  }}
                  onMouseLeave={() => setHoverIdx(null)}
                >
                  <defs>
                    <linearGradient id={`${gradId}-soil-h2`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#d97706" stopOpacity="0.25" />
                      <stop offset="100%" stopColor="#d97706" stopOpacity="0.0" />
                    </linearGradient>
                    <linearGradient id={`${gradId}-soil-h3`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#059669" stopOpacity="0.25" />
                      <stop offset="100%" stopColor="#059669" stopOpacity="0.0" />
                    </linearGradient>
                    <linearGradient id={`${gradId}-temp`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#e11d48" stopOpacity="0.2" />
                      <stop offset="100%" stopColor="#e11d48" stopOpacity="0.0" />
                    </linearGradient>
                    <linearGradient id={`${gradId}-rh`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#0284c7" stopOpacity="0.2" />
                      <stop offset="100%" stopColor="#0284c7" stopOpacity="0.0" />
                    </linearGradient>
                    <linearGradient id={`${gradId}-water-total`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#2563eb" stopOpacity="0.22" />
                      <stop offset="100%" stopColor="#2563eb" stopOpacity="0.0" />
                    </linearGradient>
                  </defs>

                  {/* VÙNG TỐI ƯU ĐỘ ẨM ĐẤT (NỀN XANH MỜ) */}
                  {metric === "soil" && seriesToggles.thresholds && (
                    <rect
                      x={left}
                      y={y(config.high[0])}
                      width={width - left - right}
                      height={Math.max(0, y(config.low[0]) - y(config.high[0]))}
                      fill="#10b981"
                      opacity={isDark ? "0.12" : "0.08"}
                    />
                  )}

                  {/* CÁC ĐƯỜNG LƯỚI NGANG TRỤC Y CHÍNH */}
                  {gridTicks.map((tick, idx) => (
                    <g key={`y-${idx}`}>
                      <line
                        x1={left}
                        y1={y(tick)}
                        x2={width - right}
                        y2={y(tick)}
                        stroke={isDark ? "#334155" : "#e2e8f0"}
                        strokeDasharray="3 4"
                      />
                      <text
                        x={left - 8}
                        y={y(tick) + 3.5}
                        textAnchor="end"
                        className="fill-slate-400 dark:fill-slate-500 text-[11px] tabular-nums font-mono"
                      >
                        {metric === "pump" ? (tick === 1 ? "BẬT" : "TẮT") : metric === "water" ? tick.toFixed(1) : tick}
                      </text>
                    </g>
                  ))}

                  {/* CÁC ĐƯỜNG LƯỚI TRỤC PHỤ BÊN PHẢI (VPD CHO CLIMATE) */}
                  {metric === "climate" &&
                    seriesToggles.vpd &&
                    vpdTicks.map((tick, idx) => (
                      <text
                        key={`vpd-${idx}`}
                        x={width - right + 8}
                        y={yVpd(tick) + 3.5}
                        textAnchor="start"
                        className="fill-purple-500 text-[10px] tabular-nums font-mono font-bold"
                      >
                        {tick.toFixed(2)}
                      </text>
                    ))}

                  {/* ĐƯỜNG NGƯỠNG VPD HOT */}
                  {metric === "climate" && seriesToggles.vpdHot && (
                    <g>
                      <line
                        x1={left}
                        y1={yVpd(config.vpdHot)}
                        x2={width - right}
                        y2={yVpd(config.vpdHot)}
                        stroke="#a855f7"
                        strokeWidth="1.5"
                        strokeDasharray="4 3"
                        opacity="0.8"
                      />
                      <text
                        x={width - right - 6}
                        y={yVpd(config.vpdHot) - 4}
                        textAnchor="end"
                        className="fill-purple-600 dark:fill-purple-400 text-[10px] font-bold"
                      >
                        Ngưỡng nóng VPD: {config.vpdHot} kPa
                      </text>
                    </g>
                  )}

                  {/* ĐƯỜNG NGƯỠNG TƯỚI HÀNG B VÀ C */}
                  {metric === "soil" && seriesToggles.thresholds && (
                    <g>
                      <line
                        x1={left}
                        y1={y(config.low[0])}
                        x2={width - right}
                        y2={y(config.low[0])}
                        stroke="#f59e0b"
                        strokeWidth="1.2"
                        strokeDasharray="4 3"
                        opacity="0.85"
                      />
                      <text
                        x={width - right - 6}
                        y={y(config.low[0]) - 4}
                        textAnchor="end"
                        className="fill-amber-600 dark:fill-amber-400 text-[10px] font-bold"
                      >
                        Ngưỡng Bật Hàng B: &lt;{config.low[0]}%
                      </text>
                    </g>
                  )}

                  {/* NHÃN THỜI GIAN TRỤC X */}
                  {points.map((p, i) => {
                    const step = Math.max(1, Math.floor(points.length / 8));
                    if (i % step !== 0 && i !== points.length - 1) return null;
                    return (
                      <text
                        key={`x-${i}`}
                        x={x(i)}
                        y={height - 8}
                        textAnchor="middle"
                        className="fill-slate-400 dark:fill-slate-500 text-[10px] tabular-nums font-mono font-medium"
                      >
                        {p.time}
                      </text>
                    );
                  })}

                  {/* VẼ CÁC ĐƯỜNG CHO TAB SOIL */}
                  {metric === "soil" && (
                    <>
                      {/* Fill mờ trung bình B & C */}
                      {seriesToggles.tbB && (
                        <path d={buildAreaPath((p) => p.h2)} fill={`url(#${gradId}-soil-h2)`} />
                      )}
                      {seriesToggles.tbC && (
                        <path d={buildAreaPath((p) => p.h3)} fill={`url(#${gradId}-soil-h3)`} />
                      )}

                      {/* Các chậu đơn lẻ nét đứt */}
                      {seriesToggles.b1 && (
                        <path
                          d={buildPath((p) => p.s1)}
                          fill="none"
                          stroke="#f59e0b"
                          strokeWidth="1.6"
                          strokeDasharray="3 3"
                          opacity="0.75"
                        />
                      )}
                      {seriesToggles.b3 && (
                        <path
                          d={buildPath((p) => p.s2)}
                          fill="none"
                          stroke="#d97706"
                          strokeWidth="1.6"
                          strokeDasharray="4 2"
                          opacity="0.75"
                        />
                      )}
                      {seriesToggles.c1 && (
                        <path
                          d={buildPath((p) => p.s3)}
                          fill="none"
                          stroke="#10b981"
                          strokeWidth="1.6"
                          strokeDasharray="3 3"
                          opacity="0.75"
                        />
                      )}
                      {seriesToggles.c3 && (
                        <path
                          d={buildPath((p) => p.s4)}
                          fill="none"
                          stroke="#059669"
                          strokeWidth="1.6"
                          strokeDasharray="4 2"
                          opacity="0.75"
                        />
                      )}

                      {/* Đường trung bình nét liền đậm */}
                      {seriesToggles.tbB && (
                        <path
                          d={buildPath((p) => p.h2)}
                          fill="none"
                          stroke="#d97706"
                          strokeWidth="2.8"
                          strokeLinecap="round"
                        />
                      )}
                      {seriesToggles.tbC && (
                        <path
                          d={buildPath((p) => p.h3)}
                          fill="none"
                          stroke="#059669"
                          strokeWidth="2.8"
                          strokeLinecap="round"
                        />
                      )}
                    </>
                  )}

                  {/* VẼ CÁC ĐƯỜNG CHO TAB CLIMATE */}
                  {metric === "climate" && (
                    <>
                      {seriesToggles.temp && (
                        <path d={buildAreaPath((p) => p.temp)} fill={`url(#${gradId}-temp)`} />
                      )}
                      {seriesToggles.rh && (
                        <path d={buildAreaPath((p) => p.rh)} fill={`url(#${gradId}-rh)`} />
                      )}

                      {seriesToggles.temp && (
                        <path
                          d={buildPath((p) => p.temp)}
                          fill="none"
                          stroke="#e11d48"
                          strokeWidth="2.6"
                          strokeLinecap="round"
                        />
                      )}
                      {seriesToggles.rh && (
                        <path
                          d={buildPath((p) => p.rh)}
                          fill="none"
                          stroke="#0284c7"
                          strokeWidth="2.6"
                          strokeLinecap="round"
                        />
                      )}
                      {seriesToggles.dewPoint && (
                        <path
                          d={buildPath((p) => p.dewPoint)}
                          fill="none"
                          stroke="#6366f1"
                          strokeWidth="1.8"
                          strokeDasharray="3 3"
                        />
                      )}
                      {seriesToggles.vpd && (
                        <path
                          d={buildPath((p) => p.vpd, true)}
                          fill="none"
                          stroke="#9333ea"
                          strokeWidth="2.4"
                          strokeDasharray="5 3"
                        />
                      )}
                    </>
                  )}

                  {/* VẼ CÁC ĐƯỜNG CHO TAB WATER */}
                  {metric === "water" && (
                    <>
                      {seriesToggles.total && (
                        <path d={buildAreaPath((p) => p.totalWater)} fill={`url(#${gradId}-water-total)`} />
                      )}

                      {seriesToggles.r1 && (
                        <path
                          d={buildPath((p) => p.r1)}
                          fill="none"
                          stroke="#d97706"
                          strokeWidth="2.4"
                          strokeLinecap="round"
                        />
                      )}
                      {seriesToggles.r2 && (
                        <path
                          d={buildPath((p) => p.r2)}
                          fill="none"
                          stroke="#059669"
                          strokeWidth="2.4"
                          strokeLinecap="round"
                        />
                      )}
                      {seriesToggles.r3 && (
                        <path
                          d={buildPath((p) => p.r3)}
                          fill="none"
                          stroke="#0284c7"
                          strokeWidth="2.4"
                          strokeLinecap="round"
                        />
                      )}
                      {seriesToggles.total && (
                        <path
                          d={buildPath((p) => p.totalWater)}
                          fill="none"
                          stroke="#2563eb"
                          strokeWidth="3.2"
                          strokeLinecap="round"
                        />
                      )}
                    </>
                  )}

                  {/* VẼ BẬC THANG CHO TAB PUMP & VAN */}
                  {metric === "pump" && (
                    <>
                      {/* Bơm dạng thanh bar */}
                      {seriesToggles.pump &&
                        points.map((p, i) => {
                          const barW = Math.max(2, (width - left - right) / points.length - 2);
                          return (
                            <rect
                              key={`p-${i}`}
                              x={x(i) - barW / 2}
                              y={p.pump ? y(1) : height - bottom - 4}
                              width={barW}
                              height={p.pump ? height - bottom - y(1) : 4}
                              rx={1.5}
                              fill={p.pump ? "#10b981" : isDark ? "#334155" : "#cbd5e1"}
                              opacity={p.pump ? 0.9 : 0.4}
                            />
                          );
                        })}

                      {/* Đường van A, B, C */}
                      {seriesToggles.v1 && (
                        <path
                          d={buildPath((p) => (p.v1 ? 0.75 : 0.05))}
                          fill="none"
                          stroke="#f59e0b"
                          strokeWidth="2"
                        />
                      )}
                      {seriesToggles.v2 && (
                        <path
                          d={buildPath((p) => (p.v2 ? 0.55 : 0.05))}
                          fill="none"
                          stroke="#10b981"
                          strokeWidth="2"
                        />
                      )}
                      {seriesToggles.v3 && (
                        <path
                          d={buildPath((p) => (p.v3 ? 0.35 : 0.05))}
                          fill="none"
                          stroke="#0284c7"
                          strokeWidth="2"
                        />
                      )}
                    </>
                  )}

                  {/* THƯỚC DÓNG DỌC KHI HOVER */}
                  {hoverIdx !== null && (
                    <g>
                      <line
                        x1={x(hoverIdx)}
                        y1={top}
                        x2={x(hoverIdx)}
                        y2={height - bottom}
                        stroke={isDark ? "#94a3b8" : "#64748b"}
                        strokeWidth="1.5"
                        strokeDasharray="3 3"
                      />
                      <circle
                        cx={x(hoverIdx)}
                        cy={height - bottom}
                        r="3.5"
                        fill={isDark ? "#38bdf8" : "#0284c7"}
                      />
                    </g>
                  )}
                </svg>
              </div>
            )}

            {/* HỘP TOOLTIP THÔNG TIN CHI TIẾT TẠI MỐC THỜI GIAN HOVER */}
            {activePoint && (
              <div className="mt-3 p-3 rounded-xl bg-slate-900 text-white dark:bg-slate-800 dark:border dark:border-slate-700 shadow-xl flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2">
                  <span className="p-1.5 rounded-lg bg-slate-800 dark:bg-slate-700 text-sky-400 font-bold font-mono">
                    <Clock className="w-3.5 h-3.5 inline mr-1" />
                    {activePoint.fullTime}
                  </span>
                  {activePoint.pump && (
                    <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-bold border border-emerald-500/30">
                      Bơm đang BẬT
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-semibold tabular-nums">
                  {metric === "soil" && (
                    <>
                      <span className="text-amber-400">
                        TB Hàng B: <strong className="text-white">{activePoint.h2?.toFixed(1) ?? "—"}%</strong>
                        <span className="text-[10px] text-slate-400 ml-1">
                          (B1:{activePoint.s1?.toFixed(1) ?? "—"} | B3:{activePoint.s2?.toFixed(1) ?? "—"})
                        </span>
                      </span>
                      <span className="text-emerald-400">
                        TB Hàng C: <strong className="text-white">{activePoint.h3?.toFixed(1) ?? "—"}%</strong>
                        <span className="text-[10px] text-slate-400 ml-1">
                          (C1:{activePoint.s3?.toFixed(1) ?? "—"} | C3:{activePoint.s4?.toFixed(1) ?? "—"})
                        </span>
                      </span>
                    </>
                  )}

                  {metric === "climate" && (
                    <>
                      <span className="text-rose-400">
                        Nhiệt độ: <strong className="text-white">{activePoint.temp?.toFixed(1) ?? "—"} °C</strong>
                      </span>
                      <span className="text-sky-400">
                        Độ ẩm: <strong className="text-white">{activePoint.rh?.toFixed(0) ?? "—"} %</strong>
                      </span>
                      <span className="text-purple-400">
                        VPD: <strong className="text-white">{activePoint.vpd?.toFixed(2) ?? "—"} kPa</strong>
                      </span>
                      {activePoint.dewPoint !== null && (
                        <span className="text-indigo-400">
                          Điểm sương: <strong className="text-white">{activePoint.dewPoint.toFixed(1)} °C</strong>
                        </span>
                      )}
                    </>
                  )}

                  {metric === "water" && (
                    <>
                      <span className="text-amber-400">
                        Hàng A: <strong className="text-white">{activePoint.r1.toFixed(2)} L</strong>
                      </span>
                      <span className="text-emerald-400">
                        Hàng B: <strong className="text-white">{activePoint.r2.toFixed(2)} L</strong>
                      </span>
                      <span className="text-sky-400">
                        Hàng C: <strong className="text-white">{activePoint.r3.toFixed(2)} L</strong>
                      </span>
                      <span className="text-blue-400">
                        Tổng cộng: <strong className="text-white">{activePoint.totalWater.toFixed(2)} L</strong>
                      </span>
                    </>
                  )}

                  {metric === "pump" && (
                    <>
                      <span>
                        Bơm:{" "}
                        <strong className={activePoint.pump ? "text-emerald-400" : "text-slate-400"}>
                          {activePoint.pump ? "BẬT" : "DỪNG"}
                        </strong>
                      </span>
                      <span>
                        Van A:{" "}
                        <strong className={activePoint.v1 ? "text-emerald-400" : "text-slate-400"}>
                          {activePoint.v1 ? "MỞ" : "ĐÓNG"}
                        </strong>
                      </span>
                      <span>
                        Van B:{" "}
                        <strong className={activePoint.v2 ? "text-emerald-400" : "text-slate-400"}>
                          {activePoint.v2 ? "MỞ" : "ĐÓNG"}
                        </strong>
                      </span>
                      <span>
                        Van C:{" "}
                        <strong className={activePoint.v3 ? "text-emerald-400" : "text-slate-400"}>
                          {activePoint.v3 ? "MỞ" : "ĐÓNG"}
                        </strong>
                      </span>
                      <span>
                        Bồn:{" "}
                        <strong className={activePoint.tank ? "text-sky-400" : "text-rose-400"}>
                          {activePoint.tank ? "ĐỦ NƯỚC" : "CẠN"}
                        </strong>
                      </span>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* CHÚ THÍCH & CÔNG TẮC BẬT/TẮT TỪNG ĐƯỜNG ĐỒ THỊ */}
          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500 dark:text-slate-400 mb-2">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Bật / Tắt đường thông số trên biểu đồ:</span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              {metric === "soil" && (
                <>
                  <button
                    type="button"
                    onClick={() => toggleSeries("tbB")}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold transition-all ${
                      seriesToggles.tbB
                        ? "bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/80 dark:text-amber-200 dark:border-amber-800"
                        : "opacity-40 line-through border-slate-300 dark:border-slate-700"
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-600" />
                    TB Hàng B
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleSeries("b1")}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold transition-all ${
                      seriesToggles.b1
                        ? "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800"
                        : "opacity-40 line-through border-slate-300 dark:border-slate-700"
                    }`}
                  >
                    <span className="w-2 h-2 rounded-xs border border-amber-600 border-dashed" />
                    Chậu B-1
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleSeries("b3")}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold transition-all ${
                      seriesToggles.b3
                        ? "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800"
                        : "opacity-40 line-through border-slate-300 dark:border-slate-700"
                    }`}
                  >
                    <span className="w-2 h-2 rounded-xs border border-amber-700 border-dashed" />
                    Chậu B-3
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleSeries("tbC")}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold transition-all ${
                      seriesToggles.tbC
                        ? "bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-950/80 dark:text-emerald-200 dark:border-emerald-800"
                        : "opacity-40 line-through border-slate-300 dark:border-slate-700"
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
                    TB Hàng C
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleSeries("c1")}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold transition-all ${
                      seriesToggles.c1
                        ? "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                        : "opacity-40 line-through border-slate-300 dark:border-slate-700"
                    }`}
                  >
                    <span className="w-2 h-2 rounded-xs border border-emerald-600 border-dashed" />
                    Chậu C-1
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleSeries("c3")}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold transition-all ${
                      seriesToggles.c3
                        ? "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                        : "opacity-40 line-through border-slate-300 dark:border-slate-700"
                    }`}
                  >
                    <span className="w-2 h-2 rounded-xs border border-emerald-700 border-dashed" />
                    Chậu C-3
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleSeries("thresholds")}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold transition-all ${
                      seriesToggles.thresholds
                        ? "bg-slate-200 text-slate-800 border-slate-300 dark:bg-slate-700 dark:text-slate-200 dark:border-slate-600"
                        : "opacity-40 line-through border-slate-300 dark:border-slate-700"
                    }`}
                  >
                    <span className="w-3 h-1.5 bg-emerald-300 rounded-xs" />
                    Vùng tối ưu &amp; Ngưỡng
                  </button>
                </>
              )}

              {metric === "climate" && (
                <>
                  <button
                    type="button"
                    onClick={() => toggleSeries("temp")}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold transition-all ${
                      seriesToggles.temp
                        ? "bg-rose-100 text-rose-900 border-rose-300 dark:bg-rose-950/80 dark:text-rose-200 dark:border-rose-800"
                        : "opacity-40 line-through border-slate-300 dark:border-slate-700"
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-600" />
                    Nhiệt độ (°C)
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleSeries("rh")}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold transition-all ${
                      seriesToggles.rh
                        ? "bg-sky-100 text-sky-900 border-sky-300 dark:bg-sky-950/80 dark:text-sky-200 dark:border-sky-800"
                        : "opacity-40 line-through border-slate-300 dark:border-slate-700"
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full bg-sky-600" />
                    Độ ẩm không khí (%)
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleSeries("vpd")}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold transition-all ${
                      seriesToggles.vpd
                        ? "bg-purple-100 text-purple-900 border-purple-300 dark:bg-purple-950/80 dark:text-purple-200 dark:border-purple-800"
                        : "opacity-40 line-through border-slate-300 dark:border-slate-700"
                    }`}
                  >
                    <span className="w-3 h-0.5 bg-purple-600 border border-purple-600" />
                    Nhu cầu bốc hơi VPD (kPa)
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleSeries("vpdHot")}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold transition-all ${
                      seriesToggles.vpdHot
                        ? "bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/80 dark:text-amber-200 dark:border-amber-800"
                        : "opacity-40 line-through border-slate-300 dark:border-slate-700"
                    }`}
                  >
                    <span className="w-3 h-0.5 bg-purple-400 border-dashed" />
                    Ngưỡng VPD nắng nóng (≥{config.vpdHot} kPa)
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleSeries("dewPoint")}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold transition-all ${
                      seriesToggles.dewPoint
                        ? "bg-indigo-100 text-indigo-900 border-indigo-300 dark:bg-indigo-950/80 dark:text-indigo-200 dark:border-indigo-800"
                        : "opacity-40 line-through border-slate-300 dark:border-slate-700"
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full bg-indigo-500" />
                    Điểm sương (°C)
                  </button>
                </>
              )}

              {metric === "water" && (
                <>
                  <button
                    type="button"
                    onClick={() => toggleSeries("r1")}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold transition-all ${
                      seriesToggles.r1
                        ? "bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/80 dark:text-amber-200 dark:border-amber-800"
                        : "opacity-40 line-through border-slate-300 dark:border-slate-700"
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-600" />
                    Hàng A (Hẹn giờ)
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleSeries("r2")}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold transition-all ${
                      seriesToggles.r2
                        ? "bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-950/80 dark:text-emerald-200 dark:border-emerald-800"
                        : "opacity-40 line-through border-slate-300 dark:border-slate-700"
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
                    Hàng B (Độ ẩm đất)
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleSeries("r3")}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold transition-all ${
                      seriesToggles.r3
                        ? "bg-sky-100 text-sky-900 border-sky-300 dark:bg-sky-950/80 dark:text-sky-200 dark:border-sky-800"
                        : "opacity-40 line-through border-slate-300 dark:border-slate-700"
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full bg-sky-600" />
                    Hàng C (Đa cảm biến)
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleSeries("total")}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold transition-all ${
                      seriesToggles.total
                        ? "bg-blue-100 text-blue-900 border-blue-300 dark:bg-blue-950/80 dark:text-blue-200 dark:border-blue-800"
                        : "opacity-40 line-through border-slate-300 dark:border-slate-700"
                    }`}
                  >
                    <span className="w-3 h-1 bg-blue-600 rounded-xs" />
                    Tổng nước tích lũy
                  </button>
                </>
              )}

              {metric === "pump" && (
                <>
                  <button
                    type="button"
                    onClick={() => toggleSeries("pump")}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold transition-all ${
                      seriesToggles.pump
                        ? "bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-950/80 dark:text-emerald-200 dark:border-emerald-800"
                        : "opacity-40 line-through border-slate-300 dark:border-slate-700"
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
                    Bơm 12V
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleSeries("v1")}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold transition-all ${
                      seriesToggles.v1
                        ? "bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/80 dark:text-amber-200 dark:border-amber-800"
                        : "opacity-40 line-through border-slate-300 dark:border-slate-700"
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                    Van A
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleSeries("v2")}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold transition-all ${
                      seriesToggles.v2
                        ? "bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-950/80 dark:text-emerald-200 dark:border-emerald-800"
                        : "opacity-40 line-through border-slate-300 dark:border-slate-700"
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                    Van B
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleSeries("v3")}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold transition-all ${
                      seriesToggles.v3
                        ? "bg-sky-100 text-sky-900 border-sky-300 dark:bg-sky-950/80 dark:text-sky-200 dark:border-sky-800"
                        : "opacity-40 line-through border-slate-300 dark:border-slate-700"
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full bg-sky-500" />
                    Van C
                  </button>
                </>
              )}
            </div>
          </div>

          {/* BẢNG DỮ LIỆU SỐ LIỆU CHI TIẾT (KHI BẬT) */}
          {showTable && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 flex items-center justify-between text-xs font-bold">
                <span>Bảng dữ liệu {points.length} mốc ghi nhận</span>
                <span className="text-slate-500 dark:text-slate-400 font-normal">Được sắp xếp theo thời gian mới nhất</span>
              </div>
              <div className="max-h-60 overflow-y-auto text-xs">
                <table className="w-full text-left border-collapse tabular-nums">
                  <thead className="bg-slate-50 dark:bg-slate-850 sticky top-0 text-[11px] font-bold text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="p-2">Thời gian</th>
                      {metric === "soil" && (
                        <>
                          <th className="p-2 text-amber-600">TB Hàng B</th>
                          <th className="p-2 text-slate-500">Chậu B1</th>
                          <th className="p-2 text-slate-500">Chậu B3</th>
                          <th className="p-2 text-emerald-600">TB Hàng C</th>
                          <th className="p-2 text-slate-500">Chậu C1</th>
                          <th className="p-2 text-slate-500">Chậu C3</th>
                        </>
                      )}
                      {metric === "climate" && (
                        <>
                          <th className="p-2 text-rose-600">Nhiệt độ (°C)</th>
                          <th className="p-2 text-sky-600">Độ ẩm KK (%)</th>
                          <th className="p-2 text-purple-600">Bốc hơi VPD (kPa)</th>
                          <th className="p-2 text-indigo-600">Điểm sương (°C)</th>
                        </>
                      )}
                      {metric === "water" && (
                        <>
                          <th className="p-2 text-amber-600">Hàng A (L)</th>
                          <th className="p-2 text-emerald-600">Hàng B (L)</th>
                          <th className="p-2 text-sky-600">Hàng C (L)</th>
                          <th className="p-2 text-blue-600 font-bold">Tổng (L)</th>
                        </>
                      )}
                      {metric === "pump" && (
                        <>
                          <th className="p-2 text-emerald-600">Bơm 12V</th>
                          <th className="p-2">Van A</th>
                          <th className="p-2">Van B</th>
                          <th className="p-2">Van C</th>
                          <th className="p-2">Phao Bồn</th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                    {[...points].reverse().map((p, idx) => (
                      <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                        <td className="p-2 font-mono text-slate-500">{p.fullTime}</td>
                        {metric === "soil" && (
                          <>
                            <td className="p-2 font-bold text-amber-700 dark:text-amber-400">
                              {p.h2 != null ? `${p.h2.toFixed(1)}%` : "—"}
                            </td>
                            <td className="p-2 text-slate-600 dark:text-slate-400">{p.s1 != null ? `${p.s1.toFixed(1)}%` : "—"}</td>
                            <td className="p-2 text-slate-600 dark:text-slate-400">{p.s2 != null ? `${p.s2.toFixed(1)}%` : "—"}</td>
                            <td className="p-2 font-bold text-emerald-700 dark:text-emerald-400">
                              {p.h3 != null ? `${p.h3.toFixed(1)}%` : "—"}
                            </td>
                            <td className="p-2 text-slate-600 dark:text-slate-400">{p.s3 != null ? `${p.s3.toFixed(1)}%` : "—"}</td>
                            <td className="p-2 text-slate-600 dark:text-slate-400">{p.s4 != null ? `${p.s4.toFixed(1)}%` : "—"}</td>
                          </>
                        )}
                        {metric === "climate" && (
                          <>
                            <td className="p-2 font-bold text-rose-700 dark:text-rose-400">
                              {p.temp != null ? `${p.temp.toFixed(1)}` : "—"}
                            </td>
                            <td className="p-2 font-bold text-sky-700 dark:text-sky-400">
                              {p.rh != null ? `${p.rh.toFixed(0)}` : "—"}
                            </td>
                            <td className="p-2 font-bold text-purple-700 dark:text-purple-400">
                              {p.vpd != null ? `${p.vpd.toFixed(2)}` : "—"}
                            </td>
                            <td className="p-2 text-indigo-700 dark:text-indigo-400">
                              {p.dewPoint != null ? `${p.dewPoint.toFixed(1)}` : "—"}
                            </td>
                          </>
                        )}
                        {metric === "water" && (
                          <>
                            <td className="p-2 font-semibold text-amber-700 dark:text-amber-400">{p.r1.toFixed(2)}</td>
                            <td className="p-2 font-semibold text-emerald-700 dark:text-emerald-400">{p.r2.toFixed(2)}</td>
                            <td className="p-2 font-semibold text-sky-700 dark:text-sky-400">{p.r3.toFixed(2)}</td>
                            <td className="p-2 font-black text-blue-700 dark:text-blue-400">{p.totalWater.toFixed(2)}</td>
                          </>
                        )}
                        {metric === "pump" && (
                          <>
                            <td className="p-2">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                  p.pump ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"
                                }`}
                              >
                                {p.pump ? "BẬT" : "DỪNG"}
                              </span>
                            </td>
                            <td className="p-2">{p.v1 ? "MỞ" : "ĐÓNG"}</td>
                            <td className="p-2">{p.v2 ? "MỞ" : "ĐÓNG"}</td>
                            <td className="p-2">{p.v3 ? "MỞ" : "ĐÓNG"}</td>
                            <td className="p-2">{p.tank ? "ĐẦY" : "CẠN"}</td>
                          </>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* FOOTER MODAL */}
        <div className="px-4 sm:px-6 py-3 bg-slate-50 dark:bg-slate-800 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 shrink-0">
          <div className="flex items-center gap-1.5 font-medium">
            <Sparkles className="w-4 h-4 text-emerald-600" />
            <span>Biểu đồ thời gian thực đồng bộ trực tiếp từ vi điều khiển STM32</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white dark:bg-white dark:text-slate-900 font-bold transition-colors"
          >
            Đóng biểu đồ
          </button>
        </div>
      </div>
    </div>
  );
}
