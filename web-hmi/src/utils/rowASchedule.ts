import type { SystemConfig } from "../types";

export const MAX_ROW_A_SCHEDULES = 24;

type Schedule = Pick<SystemConfig, "scheduleHour" | "scheduleMinute">;

export function formatScheduleTime(config: Schedule, index: number): string {
  return `${String(config.scheduleHour[index]).padStart(2, "0")}:${String(config.scheduleMinute[index]).padStart(2, "0")}`;
}

export function scheduleError(config: Schedule): string | null {
  const { scheduleHour: hours, scheduleMinute: minutes } = config;
  if (!Array.isArray(hours) || !Array.isArray(minutes) || hours.length < 1 || hours.length > MAX_ROW_A_SCHEDULES || hours.length !== minutes.length) {
    return `Hàng A cần từ 1 đến ${MAX_ROW_A_SCHEDULES} lịch tưới với đầy đủ giờ và phút.`;
  }
  const seen = new Set<number>();
  for (let i = 0; i < hours.length; i++) {
    if (!Number.isInteger(hours[i]) || hours[i] < 0 || hours[i] > 23 || !Number.isInteger(minutes[i]) || minutes[i] < 0 || minutes[i] > 59) {
      return `Vui lòng nhập giờ hợp lệ cho lần tưới ${i + 1}.`;
    }
    const time = hours[i] * 60 + minutes[i];
    if (seen.has(time)) return `Giờ tưới ${formatScheduleTime(config, i)} bị trùng. Mỗi lần cần một giờ riêng.`;
    seen.add(time);
  }
  return null;
}

export function resizeSchedule(config: Schedule, count: number): Schedule {
  const hours = config.scheduleHour.slice(0, count);
  const minutes = config.scheduleMinute.slice(0, count);
  const used = new Set(hours.map((h, i) => h * 60 + minutes[i]));
  while (hours.length < count) {
    // Suggest the next unused hour; the user can edit every suggested time.
    let time = hours.length ? (hours[hours.length - 1] * 60 + minutes[minutes.length - 1] + 60) % 1440 : 360;
    while (used.has(time)) time = (time + 1) % 1440;
    used.add(time);
    hours.push(Math.floor(time / 60));
    minutes.push(time % 60);
  }
  return { scheduleHour: hours, scheduleMinute: minutes };
}
