// Run without a browser or API: node scripts/test-row-a-schedule.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

async function loadTs(file) {
  const source = readFileSync(new URL(file, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } });
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
}
const { resizeSchedule, scheduleError, formatScheduleTime } = await loadTs("../src/utils/rowASchedule.ts");
const { getNextRowASchedule } = await loadTs("../src/utils/weather.ts");
const legacy = { scheduleHour: [6, 17], scheduleMinute: [0, 0] };
assert.equal(scheduleError(legacy), null);
const expanded = resizeSchedule(legacy, 24);
assert.equal(scheduleError(expanded), null);
assert.equal(expanded.scheduleHour.length, 24);
assert.deepEqual(expanded.scheduleHour.slice(0, 2), [6, 17]);
assert.deepEqual(legacy.scheduleHour, [6, 17]);
assert.deepEqual(resizeSchedule(expanded, 1), { scheduleHour: [6], scheduleMinute: [0] });
assert.equal(formatScheduleTime({ scheduleHour: [0], scheduleMinute: [5] }, 0), "00:05");
for (const invalid of [
  { scheduleHour: [], scheduleMinute: [] },
  { scheduleHour: Array(25).fill(6), scheduleMinute: Array(25).fill(0) },
  { scheduleHour: [6], scheduleMinute: [0, 0] },
  { scheduleHour: [24], scheduleMinute: [0] },
  { scheduleHour: [6], scheduleMinute: [60] },
  { scheduleHour: [6, 6], scheduleMinute: [0, 0] },
]) assert.ok(scheduleError(invalid));
const now = new Date(2026, 10, 17, 12, 0).getTime();
const config = { scheduleHour: [6, 17, 12, 0], scheduleMinute: [0, 0, 30, 5] };
assert.equal(getNextRowASchedule(config, now).timeStr, "12:30");
assert.equal(getNextRowASchedule(config, now).slotLabel, "Cữ #3");
const next = getNextRowASchedule(config, new Date(2026, 10, 17, 23, 59).getTime());
assert.equal(next.timeStr, "00:05");
assert.equal(next.isTomorrow, true);
assert.equal(getNextRowASchedule(resizeSchedule(legacy, 1), now).isTomorrow, true);
console.log("Row A schedule: legacy, resize 1–24, validation and next-slot/day rollover passed.");
