import React, { useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, Clock, Info } from "lucide-react";
import type { AlertItem, CommandRecord, IrrigationEvent } from "../types";
import { EVENT_META, formatRowName } from "../types";

interface LogsTabProps {
  events: IrrigationEvent[];
  alerts: AlertItem[];
  commands: CommandRecord[];
  canControl: boolean;
  busy: boolean;
  onClearFault: () => void;
}

export default function LogsTab({ events, alerts, commands, canControl, busy, onClearFault }: LogsTabProps) {
  const [rowFilter, setRowFilter] = useState<"all" | "1" | "2" | "3">("all");

  const filteredEvents = useMemo(() => {
    if (rowFilter === "all") return events;
    return events.filter((e) => String(e.row) === rowFilter);
  }, [events, rowFilter]);

  return (
    <div className="space-y-5">
      {/* Cảnh báo sự cố */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h2 className="text-sm font-bold text-slate-800">Cảnh báo an toàn &amp; Lỗi phần cứng</h2>
            <p className="text-xs text-slate-500">Van mở không lưu lượng, rò rỉ van khi đóng, bồn cạn, quá giờ mở tối đa</p>
          </div>
          <button
            type="button"
            disabled={!canControl || busy}
            onClick={onClearFault}
            className="px-3.5 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold disabled:opacity-40"
          >
            Gửi lệnh Xóa lỗi (clear_fault)
          </button>
        </div>

        {alerts.length === 0 ? (
          <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 px-4 py-3 text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            Hệ thống không ghi nhận cảnh báo lỗi nào gần đây.
          </div>
        ) : (
          <div className="space-y-2">
            {alerts.map((al) => {
              const meta = EVENT_META[al.type];
              return (
                <div key={al.id} className="rounded-xl border border-rose-200 bg-rose-50/70 px-4 py-3 flex items-start gap-3 text-xs">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-rose-900">{meta?.label ?? al.type}</span>
                      <span className="text-rose-700 tabular-nums">{new Date(al.timestamp).toLocaleString("vi-VN")}</span>
                    </div>
                    <p className="text-rose-800 mt-1">{al.message}</p>
                    {meta?.hint && <p className="text-rose-700/80 mt-0.5">Gợi ý xử lý: {meta.hint}</p>}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Nhật ký tưới + Hàng đợi lệnh 2 cột */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-800">Nhật ký sự kiện tưới</h2>
              <p className="text-xs text-slate-500">Ghi nhận giờ, hàng, thể tích cấp và lý do đóng/mở van</p>
            </div>
            <select
              value={rowFilter}
              onChange={(e) => setRowFilter(e.target.value as "all" | "1" | "2" | "3")}
              className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700"
            >
              <option value="all">Tất cả 3 hàng (A, B, C)</option>
              <option value="1">Chỉ Hàng A</option>
              <option value="2">Chỉ Hàng B</option>
              <option value="3">Chỉ Hàng C</option>
            </select>
          </div>

          {filteredEvents.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">Chưa có sự kiện nào được ghi nhận.</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredEvents.map((ev) => {
                const meta = EVENT_META[ev.type] ?? {
                  label: ev.type,
                  level: "info" as const,
                  hint: "",
                };
                const badgeCls =
                  meta.level === "critical"
                    ? "bg-rose-100 text-rose-800"
                    : meta.level === "warning"
                      ? "bg-amber-100 text-amber-800"
                      : "bg-emerald-50 text-emerald-800";

                return (
                  <div key={ev.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                    <div className="flex items-start gap-2.5">
                      <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`px-2 py-0.5 rounded-md font-bold ${badgeCls}`}>{meta.label}</span>
                          <span className="font-semibold text-slate-700">{ev.row > 0 ? formatRowName(ev.row) : "Hệ thống"}</span>
                        </div>
                        <p className="text-slate-500 mt-1">{ev.reason || meta.hint}</p>
                      </div>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <div className="font-bold text-slate-800">{ev.liters !== null ? `${ev.liters.toFixed(2)} L` : "—"}</div>
                      <div className="text-[11px] text-slate-400">{new Date(ev.recorded_at).toLocaleString("vi-VN")}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs">
          <h2 className="text-sm font-bold text-slate-800 mb-1">Lịch sử lệnh từ xa</h2>
          <p className="text-xs text-slate-500 mb-4">Các lệnh điều khiển gửi xuống STM32 qua MQTT</p>

          {commands.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">Chưa có lệnh nào được gửi.</div>
          ) : (
            <div className="space-y-2.5">
              {commands.map((cmd) => (
                <div key={cmd.id} className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 text-xs">
                  <div className="flex items-center justify-between font-bold text-slate-800">
                    <span>
                      {cmd.action.toUpperCase()} {cmd.row ? `• ${formatRowName(cmd.row)}` : ""}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[10px]">
                      <Clock className="w-3 h-3" /> {cmd.status}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
                    {new Date(cmd.created_at).toLocaleString("vi-VN")}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
