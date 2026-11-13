import React, { useState } from "react";
import {
  Clock,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSun,
  Droplets,
  LocateFixed,
  MapPin,
  Moon,
  RefreshCw,
  Search,
  Sun,
  Sunrise,
  Wind,
  X,
} from "lucide-react";
import type { SystemConfig, TelemetrySample, WeatherData, WeatherLocation } from "../types";
import {
  describeWmoWeather,
  extractHmFromIso,
  formatClockHms,
  formatDateLongVi,
  formatForecastDayLabel,
  getNextRowASchedule,
  getWeatherIrrigationAdvice,
  PRESET_WEATHER_LOCATIONS,
  type WeatherVisualKind,
} from "../utils/weather";

interface WeatherForecastCardProps {
  nowMs: number;
  config: SystemConfig;
  sample: TelemetrySample | null;
  weather: WeatherData | null;
  location: WeatherLocation;
  loading: boolean;
  error: string;
  canControl: boolean;
  busy: boolean;
  onRefresh: () => void;
  onSelectLocation: (loc: WeatherLocation) => void;
  onSearchLocations: (query: string) => Promise<WeatherLocation[]>;
  onUseGps: () => void;
  onSyncRtc?: () => void;
}

export function WeatherGlyph({
  kind,
  isDay = true,
  className = "w-5 h-5",
}: {
  kind: WeatherVisualKind;
  isDay?: boolean;
  className?: string;
}) {
  switch (kind) {
    case "clear":
      return isDay ? (
        <Sun className={`${className} text-amber-500`} />
      ) : (
        <Moon className={`${className} text-indigo-400`} />
      );
    case "partly":
      return <CloudSun className={`${className} text-amber-500`} />;
    case "cloudy":
      return <Cloud className={`${className} text-slate-500`} />;
    case "fog":
      return <CloudFog className={`${className} text-slate-400`} />;
    case "drizzle":
      return <CloudDrizzle className={`${className} text-sky-500`} />;
    case "rain":
      return <CloudRain className={`${className} text-sky-600`} />;
    case "storm":
      return <CloudLightning className={`${className} text-violet-600`} />;
  }
}

export default function WeatherForecastCard({
  nowMs,
  config,
  sample,
  weather,
  location,
  loading,
  error,
  canControl,
  busy,
  onRefresh,
  onSelectLocation,
  onSearchLocations,
  onUseGps,
  onSyncRtc,
}: WeatherForecastCardProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<WeatherLocation[]>([]);
  const [searchError, setSearchError] = useState("");

  const clockStr = formatClockHms(nowMs);
  const dateStr = formatDateLongVi(nowMs);
  const nextSched = getNextRowASchedule(config, nowMs);
  const rtcTime = sample?.rtc_time ?? null;

  const curMeta = weather ? describeWmoWeather(weather.current.weatherCode, weather.current.isDay) : null;
  const todayDaily = weather?.daily[0];
  const advice = weather ? getWeatherIrrigationAdvice(weather) : null;

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchText.trim();
    if (q.length < 2) {
      setSearchError("Nhập ít nhất 2 ký tự để tìm khu vực.");
      return;
    }
    setSearching(true);
    setSearchError("");
    try {
      const items = await onSearchLocations(q);
      setSearchResults(items);
      if (items.length === 0) {
        setSearchError(`Không tìm thấy địa điểm khớp "${q}".`);
      }
    } catch {
      setSearchError("Không truy cập được dịch vụ tìm kiếm địa điểm.");
    } finally {
      setSearching(false);
    }
  };

  return (
    <section
      id="weather-forecast-card"
      className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs space-y-4"
    >
      {/* Tiêu đề & chọn khu vực */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-center shrink-0">
            <CloudSun className="w-5 h-5 text-sky-600" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900">Thời gian thực &amp; Dự báo thời tiết khu vực</h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold">
                <MapPin className="w-3 h-3" />
                {location.name}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Đồng bộ lịch tưới theo giờ địa phương • Theo dõi mưa/nhiệt độ ngoài trời qua Open-Meteo
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setPickerOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border font-semibold transition-colors ${
              pickerOpen
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-white hover:bg-slate-50 text-slate-700 border-slate-300"
            }`}
          >
            <MapPin className="w-3.5 h-3.5" />
            {pickerOpen ? "Đóng chọn vùng" : "Đổi khu vực"}
          </button>

          <button
            type="button"
            onClick={onUseGps}
            disabled={loading}
            title="Lấy tọa độ khu vực hiện tại qua GPS trình duyệt"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold disabled:opacity-50"
          >
            <LocateFixed className="w-3.5 h-3.5 text-emerald-700" />
            GPS
          </button>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            title="Cập nhật lại dự báo thời tiết"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-sky-600" : ""}`} />
            Làm mới
          </button>
        </div>
      </div>

      {/* Bộ chọn / tìm kiếm khu vực (thu gọn gọn bên trong card) */}
      {pickerOpen && (
        <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-3 text-xs">
          <form onSubmit={handleSearchSubmit} className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[210px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Tìm tỉnh / thành / huyện (VD: Gia Lâm, Đà Lạt, Cần Thơ...)"
                className="w-full pl-8 pr-8 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 focus:outline-none focus:border-emerald-600"
              />
              {searchText && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchText("");
                    setSearchResults([]);
                    setSearchError("");
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <button
              type="submit"
              disabled={searching}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold disabled:opacity-50"
            >
              {searching ? "Đang tìm..." : "Tìm địa điểm"}
            </button>
          </form>

          {searchError && <div className="text-rose-600 font-medium">{searchError}</div>}

          {searchResults.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {searchResults.map((item, idx) => (
                <button
                  key={`${item.lat}-${item.lon}-${idx}`}
                  type="button"
                  onClick={() => {
                    onSelectLocation(item);
                    setPickerOpen(false);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-50 border border-emerald-200 text-slate-800 font-semibold transition-colors"
                >
                  {item.name}
                  {item.region ? <span className="text-slate-500 font-normal"> • {item.region}</span> : null}
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-200/80">
            <span className="text-slate-500 font-semibold mr-1">Chọn nhanh:</span>
            {PRESET_WEATHER_LOCATIONS.map((preset) => {
              const selected =
                Math.abs(preset.lat - location.lat) < 0.005 && Math.abs(preset.lon - location.lon) < 0.005;
              return (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => {
                    onSelectLocation(preset);
                    setPickerOpen(false);
                  }}
                  className={`px-2.5 py-1 rounded-lg border font-semibold transition-colors ${
                    selected
                      ? "bg-emerald-700 text-white border-emerald-700"
                      : "bg-white hover:bg-slate-100 text-slate-700 border-slate-300"
                  }`}
                >
                  {preset.name}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Nội dung chính: Đồng hồ + Thời tiết hiện tại | Dự báo 4 ngày */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Cột trái: Thời gian thực & Thời tiết hiện tại */}
        <div className="lg:col-span-5 flex flex-col gap-3">
          {/* Thẻ Đồng hồ thời gian thực & Lịch tưới */}
          <div className="rounded-xl bg-[#132a22] text-white p-4 space-y-3 shadow-xs">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[11px] uppercase tracking-wider font-semibold text-emerald-300/80 inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" /> Thời gian hệ thống
                </div>
                <div className="text-3xl font-extrabold tabular-nums tracking-tight mt-0.5 text-white">
                  {clockStr}
                </div>
                <div className="text-xs font-medium text-emerald-100/85 mt-0.5">{dateStr}</div>
              </div>

              <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-[11px] font-bold text-emerald-200 shrink-0">
                {weather?.timezone ? weather.timezone.replace("_", " ") : "GMT+7"}
              </span>
            </div>

            <div className="pt-2.5 border-t border-emerald-800/80 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg bg-emerald-950/60 border border-emerald-800/70 px-2.5 py-2">
                <div className="text-[10px] text-emerald-300/80 font-semibold">Lịch Hàng A kế tiếp</div>
                <div className="font-bold text-white tabular-nums mt-0.5">
                  {nextSched.timeStr}{" "}
                  <span className="text-[11px] font-medium text-emerald-300">
                    ({nextSched.isTomorrow ? "mai • " : ""}còn {nextSched.remainingText})
                  </span>
                </div>
              </div>

              <div className="rounded-lg bg-emerald-950/60 border border-emerald-800/70 px-2.5 py-2 flex items-center justify-between gap-1.5">
                <div>
                  <div className="text-[10px] text-emerald-300/80 font-semibold">RTC DS3231 (STM32)</div>
                  <div className="font-bold text-white tabular-nums mt-0.5">{rtcTime || "Chưa có dữ liệu"}</div>
                </div>
                {onSyncRtc && (
                  <button
                    type="button"
                    disabled={!canControl || busy}
                    onClick={onSyncRtc}
                    title="Gửi giờ hiện tại để đồng bộ module DS3231 trên STM32"
                    className="px-2 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold shrink-0 disabled:opacity-40"
                  >
                    Đồng bộ
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Thời tiết hiện tại ngoài trời */}
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-2.5 flex-1">
            {weather && curMeta ? (
              <>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-white border border-slate-200 flex items-center justify-center shadow-2xs shrink-0">
                      <WeatherGlyph kind={curMeta.kind} isDay={weather.current.isDay} className="w-6 h-6" />
                    </div>
                    <div>
                      <div className="flex items-baseline gap-2">
                        <span className="text-2xl font-extrabold text-slate-900 tabular-nums">
                          {weather.current.temperature.toFixed(1)}°C
                        </span>
                        <span className="text-xs font-bold text-slate-700">{curMeta.label}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        Cảm giác như {weather.current.apparentTemperature.toFixed(1)}°C • Cập nhật{" "}
                        {formatClockHms(Date.parse(weather.fetchedAt)).slice(0, 5)}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] tabular-nums">
                  <div className="rounded-lg bg-white border border-slate-200/70 px-2.5 py-1.5">
                    <div className="text-slate-400">Độ ẩm</div>
                    <div className="font-bold text-slate-800 inline-flex items-center gap-1 mt-0.5">
                      <Droplets className="w-3 h-3 text-sky-600" />
                      {weather.current.humidity.toFixed(0)}%
                    </div>
                  </div>
                  <div className="rounded-lg bg-white border border-slate-200/70 px-2.5 py-1.5">
                    <div className="text-slate-400">Gió</div>
                    <div className="font-bold text-slate-800 inline-flex items-center gap-1 mt-0.5">
                      <Wind className="w-3 h-3 text-slate-500" />
                      {weather.current.windSpeed.toFixed(1)} km/h
                    </div>
                  </div>
                  <div className="rounded-lg bg-white border border-slate-200/70 px-2.5 py-1.5">
                    <div className="text-slate-400">Mưa lúc này</div>
                    <div className="font-bold text-slate-800 mt-0.5">{weather.current.precipitation.toFixed(1)} mm</div>
                  </div>
                  <div className="rounded-lg bg-white border border-slate-200/70 px-2.5 py-1.5">
                    <div className="text-slate-400">Ngày / Đêm</div>
                    <div className="font-bold text-slate-800 inline-flex items-center gap-1 mt-0.5">
                      <Sunrise className="w-3 h-3 text-amber-500" />
                      {extractHmFromIso(todayDaily?.sunrise)}–{extractHmFromIso(todayDaily?.sunset)}
                    </div>
                  </div>
                </div>

                {sample?.temp_c != null && sample?.rh_pct != null && (
                  <div className="text-[11px] text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 rounded-lg px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 tabular-nums">
                    <span className="font-semibold text-amber-900 dark:text-amber-400">Không khí tại vườn:</span>
                    <span className="font-bold text-slate-800 dark:text-slate-100">
                      Nhiệt độ {sample.temp_c.toFixed(1)}°C • Độ ẩm {sample.rh_pct.toFixed(0)}%
                      {sample.vpd_kpa != null ? ` • Bốc hơi ${sample.vpd_kpa.toFixed(2)} kPa` : ""}
                    </span>
                  </div>
                )}
              </>
            ) : error ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-4 gap-2 text-xs text-slate-500">
                <Cloud className="w-6 h-6 text-slate-400" />
                <div>{error}</div>
                <button
                  type="button"
                  onClick={onRefresh}
                  className="px-3 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 font-semibold hover:bg-slate-100"
                >
                  Tải lại thời tiết
                </button>
              </div>
            ) : (
              <div className="h-full flex items-center justify-center py-6 text-xs text-slate-500">
                Đang tải dữ liệu thời tiết khu vực...
              </div>
            )}
          </div>
        </div>

        {/* Cột phải: Dự báo 4 ngày & Gợi ý điều phối tưới */}
        <div className="lg:col-span-7 flex flex-col justify-between gap-3">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-700">Dự báo 4 ngày tới</span>
              <span className="text-[11px] text-slate-500 tabular-nums">
                Tọa độ: {location.lat.toFixed(2)}°N, {location.lon.toFixed(2)}°E
              </span>
            </div>

            {weather && weather.daily.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {weather.daily.slice(0, 4).map((day, idx) => {
                  const meta = describeWmoWeather(day.weatherCode, true);
                  const { title, dateShort } = formatForecastDayLabel(day.date, idx);
                  const isRainy = day.precipitationProbMax >= 60 || day.precipitationSum >= 2;
                  return (
                    <div
                      key={day.date}
                      className={`rounded-xl border p-3 flex flex-col justify-between gap-2.5 transition-colors ${
                        idx === 0
                          ? "bg-sky-50/60 border-sky-200"
                          : "bg-slate-50/70 border-slate-200/80 hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <div>
                          <div className="text-xs font-extrabold text-slate-900">{title}</div>
                          <div className="text-[11px] text-slate-500 tabular-nums">{dateShort}</div>
                        </div>
                        <WeatherGlyph kind={meta.kind} className="w-6 h-6 shrink-0" />
                      </div>

                      <div className="text-[11px] font-semibold text-slate-700 leading-snug min-h-[2rem]">
                        {meta.label}
                      </div>

                      <div className="space-y-1 pt-1.5 border-t border-slate-200/70 tabular-nums">
                        <div className="flex items-baseline justify-between text-xs">
                          <span className="text-slate-500 font-medium">{day.tempMin.toFixed(0)}°</span>
                          <span className="font-extrabold text-slate-900 text-sm">{day.tempMax.toFixed(0)}°C</span>
                        </div>
                        <div
                          className={`text-[11px] font-semibold flex items-center justify-between ${
                            isRainy ? "text-sky-700" : "text-slate-500"
                          }`}
                        >
                          <span className="inline-flex items-center gap-0.5">
                            <Droplets className="w-3 h-3" /> {day.precipitationProbMax}%
                          </span>
                          <span>{day.precipitationSum.toFixed(1)} mm</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[0, 1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className="h-36 rounded-xl border border-slate-200/80 bg-slate-50 animate-pulse p-3"
                  />
                ))}
              </div>
            )}
          </div>

          {advice && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-start gap-2.5 ${
                advice.tone === "rain"
                  ? "bg-sky-50 border-sky-200 text-sky-900"
                  : advice.tone === "hot"
                    ? "bg-amber-50 border-amber-200 text-amber-900"
                    : "bg-emerald-50 border-emerald-200 text-emerald-900"
              }`}
            >
              <CloudRain className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Gợi ý điều phối tưới: </span>
                <span>{advice.message}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
