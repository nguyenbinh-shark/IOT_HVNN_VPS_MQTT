import type { DailyWeatherItem, SystemConfig, WeatherData, WeatherLocation } from "../types";

export const DEFAULT_WEATHER_LOCATION: WeatherLocation = {
  name: "Gia Lâm, Hà Nội (HVNN)",
  region: "Hà Nội, Việt Nam",
  lat: 21.0036,
  lon: 105.9336,
};

export const PRESET_WEATHER_LOCATIONS: WeatherLocation[] = [
  DEFAULT_WEATHER_LOCATION,
  { name: "Nội thành Hà Nội", region: "Hà Nội", lat: 21.0285, lon: 105.8542 },
  { name: "Đà Lạt", region: "Lâm Đồng", lat: 11.9404, lon: 108.4583 },
  { name: "Mộc Châu", region: "Sơn La", lat: 20.843, lon: 104.642 },
  { name: "TP. Hồ Chí Minh", region: "TP.HCM", lat: 10.8231, lon: 106.6297 },
  { name: "Cần Thơ", region: "ĐBSCL", lat: 10.0452, lon: 105.7469 },
];

export type WeatherVisualKind = "clear" | "partly" | "cloudy" | "fog" | "drizzle" | "rain" | "storm";

export interface WeatherCodeMeta {
  label: string;
  kind: WeatherVisualKind;
}

const WMO_LABELS: Record<number, WeatherCodeMeta> = {
  0: { label: "Quang đãng", kind: "clear" },
  1: { label: "Ít mây", kind: "partly" },
  2: { label: "Có mây", kind: "partly" },
  3: { label: "Nhiều mây", kind: "cloudy" },
  45: { label: "Sương mù", kind: "fog" },
  48: { label: "Sương mù ẩm", kind: "fog" },
  51: { label: "Mưa phùn nhẹ", kind: "drizzle" },
  53: { label: "Mưa phùn", kind: "drizzle" },
  55: { label: "Mưa phùn dày", kind: "drizzle" },
  56: { label: "Mưa phùn lạnh", kind: "drizzle" },
  57: { label: "Mưa phùn dày", kind: "drizzle" },
  61: { label: "Mưa nhẹ", kind: "rain" },
  63: { label: "Mưa vừa", kind: "rain" },
  65: { label: "Mưa to", kind: "rain" },
  66: { label: "Mưa lạnh nhẹ", kind: "rain" },
  67: { label: "Mưa lạnh to", kind: "rain" },
  80: { label: "Mưa rào nhẹ", kind: "rain" },
  81: { label: "Mưa rào vừa", kind: "rain" },
  82: { label: "Mưa rào rất to", kind: "storm" },
  95: { label: "Có dông", kind: "storm" },
  96: { label: "Dông kèm mưa đá", kind: "storm" },
  99: { label: "Dông mạnh", kind: "storm" },
};

export function describeWmoWeather(code: number, isDay = true): WeatherCodeMeta {
  const mapped = WMO_LABELS[code];
  if (mapped) {
    if (code === 0 && !isDay) {
      return { label: "Đêm quang mây", kind: "clear" };
    }
    return mapped;
  }
  if (code >= 95) return { label: "Dông bão", kind: "storm" };
  if (code >= 80 || (code >= 60 && code < 70)) return { label: "Có mưa", kind: "rain" };
  if (code >= 50 && code < 60) return { label: "Mưa phùn", kind: "drizzle" };
  if (code >= 40 && code < 50) return { label: "Sương mù", kind: "fog" };
  return { label: "Có mây", kind: "cloudy" };
}

export async function fetchRegionalWeather(
  location: WeatherLocation,
  signal?: AbortSignal
): Promise<WeatherData> {
  const params = new URLSearchParams({
    latitude: String(location.lat),
    longitude: String(location.lon),
    current:
      "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,rain,weather_code,wind_speed_10m",
    daily:
      "weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_sum,precipitation_probability_max",
    forecast_days: "4",
    timezone: "auto",
  });

  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`, {
    signal,
  });
  if (!res.ok) {
    throw new Error(`Open-Meteo HTTP ${res.status}`);
  }
  const raw = await res.json();
  const cur = raw?.current ?? {};
  const dailyRaw = raw?.daily ?? {};
  const dates: string[] = Array.isArray(dailyRaw.time) ? dailyRaw.time : [];

  const daily: DailyWeatherItem[] = dates.map((date, idx) => ({
    date,
    weatherCode: Number(dailyRaw.weather_code?.[idx] ?? 3),
    tempMax: Number(dailyRaw.temperature_2m_max?.[idx] ?? cur.temperature_2m ?? 0),
    tempMin: Number(dailyRaw.temperature_2m_min?.[idx] ?? cur.temperature_2m ?? 0),
    precipitationSum: Number(dailyRaw.precipitation_sum?.[idx] ?? 0),
    precipitationProbMax: Number(dailyRaw.precipitation_probability_max?.[idx] ?? 0),
    sunrise: typeof dailyRaw.sunrise?.[idx] === "string" ? dailyRaw.sunrise[idx] : undefined,
    sunset: typeof dailyRaw.sunset?.[idx] === "string" ? dailyRaw.sunset[idx] : undefined,
  }));

  return {
    location,
    fetchedAt: new Date().toISOString(),
    timezone: typeof raw?.timezone === "string" ? raw.timezone : undefined,
    current: {
      temperature: Number(cur.temperature_2m ?? 0),
      apparentTemperature: Number(cur.apparent_temperature ?? cur.temperature_2m ?? 0),
      humidity: Number(cur.relative_humidity_2m ?? 0),
      windSpeed: Number(cur.wind_speed_10m ?? 0),
      precipitation: Number(cur.precipitation ?? 0),
      rain: Number(cur.rain ?? 0),
      weatherCode: Number(cur.weather_code ?? 3),
      isDay: Number(cur.is_day ?? 1) === 1,
    },
    daily,
  };
}

export async function searchWeatherLocations(
  query: string,
  signal?: AbortSignal
): Promise<WeatherLocation[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const params = new URLSearchParams({
    name: q,
    count: "6",
    language: "vi",
  });
  const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${params.toString()}`, {
    signal,
  });
  if (!res.ok) {
    throw new Error(`Geocoding HTTP ${res.status}`);
  }
  const data = await res.json();
  const list = Array.isArray(data?.results) ? data.results : [];
  return list
    .filter((item: any) => typeof item?.latitude === "number" && typeof item?.longitude === "number")
    .map((item: any) => {
      const regionParts = [item.admin1, item.country].filter(Boolean);
      return {
        name: String(item.name || q),
        region: regionParts.join(", "),
        lat: Number(item.latitude),
        lon: Number(item.longitude),
      } satisfies WeatherLocation;
    });
}

const WEEKDAY_VI = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
const WEEKDAY_SHORT_VI = ["CN", "Th 2", "Th 3", "Th 4", "Th 5", "Th 6", "Th 7"];

export function formatClockHms(ms: number): string {
  const d = new Date(ms);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

export function formatDateLongVi(ms: number): string {
  const d = new Date(ms);
  const weekday = WEEKDAY_VI[d.getDay()] ?? "";
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${weekday}, ${dd}/${mm}/${yyyy}`;
}

export function formatDateShortVi(ms: number): string {
  const d = new Date(ms);
  const wd = WEEKDAY_SHORT_VI[d.getDay()] ?? "";
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${wd}, ${dd}/${mm}`;
}

export function formatForecastDayLabel(dateStr: string, index: number): { title: string; dateShort: string } {
  const parts = dateStr.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return { title: index === 0 ? "Hôm nay" : dateStr, dateShort: dateStr };
  }
  const [y, m, d] = parts;
  const dt = new Date(y, m - 1, d);
  const dateShort = `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
  if (index === 0) return { title: "Hôm nay", dateShort };
  if (index === 1) return { title: "Ngày mai", dateShort };
  return { title: WEEKDAY_SHORT_VI[dt.getDay()] ?? dateShort, dateShort };
}

export function extractHmFromIso(iso?: string): string {
  if (!iso) return "—";
  const match = iso.match(/T(\d{2}:\d{2})/);
  return match ? match[1] : "—";
}

export interface NextScheduleInfo {
  slotLabel: string;
  timeStr: string;
  remainingText: string;
  isTomorrow: boolean;
}

export function getNextRowASchedule(config: SystemConfig, nowMs: number): NextScheduleInfo {
  const now = new Date(nowMs);
  const candidates: { targetMs: number; slotIndex: number; h: number; m: number; isTomorrow: boolean }[] = [];

  for (let i = 0; i < config.scheduleHour.length; i++) {
    const h = Number(config.scheduleHour[i] ?? 0);
    const m = Number(config.scheduleMinute[i] ?? 0);
    const todayTarget = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0, 0).getTime();
    if (todayTarget > nowMs) {
      candidates.push({ targetMs: todayTarget, slotIndex: i + 1, h, m, isTomorrow: false });
    } else {
      const tomorrowTarget = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, h, m, 0, 0).getTime();
      candidates.push({ targetMs: tomorrowTarget, slotIndex: i + 1, h, m, isTomorrow: true });
    }
  }

  candidates.sort((a, b) => a.targetMs - b.targetMs);
  const next = candidates[0];
  const diffSec = Math.max(0, Math.floor((next.targetMs - nowMs) / 1000));
  const hrs = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;

  let remainingText = "";
  if (hrs > 0) remainingText = `${hrs}g ${String(mins).padStart(2, "0")}p`;
  else if (mins > 0) remainingText = `${mins}p ${String(secs).padStart(2, "0")}s`;
  else remainingText = `${secs} giây`;

  return {
    slotLabel: `Cữ #${next.slotIndex}`,
    timeStr: `${String(next.h).padStart(2, "0")}:${String(next.m).padStart(2, "0")}`,
    remainingText,
    isTomorrow: next.isTomorrow,
  };
}

export interface IrrigationWeatherAdvice {
  tone: "rain" | "hot" | "good";
  message: string;
}

export function getWeatherIrrigationAdvice(weather: WeatherData): IrrigationWeatherAdvice {
  const cur = weather.current;
  const today = weather.daily[0];
  const tomorrow = weather.daily[1];
  const todayRainProb = today?.precipitationProbMax ?? 0;
  const tomorrowRainProb = tomorrow?.precipitationProbMax ?? 0;

  if (cur.rain > 0.2 || cur.precipitation > 0.2 || cur.weatherCode >= 61) {
    return {
      tone: "rain",
      message: `Khu vực đang có mưa (${cur.precipitation.toFixed(1)} mm). Nên bật AUTO hoặc theo dõi S1–S4 để tránh tưới thừa.`,
    };
  }
  if (todayRainProb >= 65 || tomorrowRainProb >= 75) {
    const prob = Math.max(todayRainProb, tomorrowRainProb);
    const when = todayRainProb >= 65 ? "hôm nay" : "ngày mai";
    return {
      tone: "rain",
      message: `Xác suất mưa ${when} đạt ${prob}%. Hàng B & C ở chế độ AUTO sẽ tự hoãn tưới nếu ẩm đất còn cao.`,
    };
  }
  if (cur.temperature >= 33 || (cur.temperature >= 30 && cur.humidity <= 52)) {
    return {
      tone: "hot",
      message: `Ngoài trời nắng nóng (${cur.temperature.toFixed(1)}°C, ẩm ${cur.humidity}%). Theo dõi sát chỉ số VPD của Hàng C để bù ẩm kịp thời.`,
    };
  }
  return {
    tone: "good",
    message: "Thời tiết khu vực ổn định, phù hợp vận hành tưới nhỏ giọt theo lịch Hàng A và cảm biến Hàng B/C.",
  };
}
