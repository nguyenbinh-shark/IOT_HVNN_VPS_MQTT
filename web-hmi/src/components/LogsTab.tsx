import React, { useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, Clock, Info, User } from "lucide-react";
import type { AlertItem, CommandRecord, IrrigationEvent, MqttMessageLog } from "../types";
import { EVENT_META, formatRowName } from "../types";

function getPerformerForEvent(ev: IrrigationEvent, commands: CommandRecord[]): string | null {
  if (ev.performer_name) return ev.performer_name;

  const type = ev.type || "";
  const isStart = type.includes("start") || type === "pump_on";
  const isStop = type.includes("stop") || type === "pump_off";
  if (!isStart && !isStop && type !== "estop") return null;

  const targetAction = isStart
    ? (type === "pump_on" ? "pump_on" : "start")
    : (type === "pump_off" ? "pump_off" : (type === "estop" ? "estop" : "stop"));

  const evTime = new Date(ev.recorded_at).getTime();
  let bestCmd: CommandRecord | null = null;
  let minDiff = 1800000; // 30 phút

  for (const cmd of commands) {
    if (!cmd.performer_name) continue;
    const cmdAction = (cmd.action || "").trim().toLowerCase();
    if (cmdAction !== targetAction) continue;

    if (ev.row && cmd.params) {
      const cmdRow = typeof cmd.params === "object" ? (cmd.params as Record<string, any>).row : null;
      if (cmdRow && Number(cmdRow) !== Number(ev.row)) continue;
    }

    const cmdTime = new Date(cmd.created_at || (cmd as any).executed_at || 0).getTime();
    if (cmdTime > 0 && !isNaN(cmdTime) && !isNaN(evTime)) {
      const diff = Math.abs(evTime - cmdTime);
      if (diff < minDiff) {
        minDiff = diff;
        bestCmd = cmd;
      }
    } else if (!bestCmd) {
      bestCmd = cmd;
    }
  }

  return bestCmd?.performer_name ?? null;
}

interface LogsTabProps {
  events: IrrigationEvent[];
  mqttMessages: MqttMessageLog[];
  showMqttMessages: boolean;
  alerts: AlertItem[];
  commands: CommandRecord[];
  userHistory?: { id: string | number; performer_name?: string | null; event_type: string; description: string; timestamp: string }[];
  canControl: boolean;
  busy: boolean;
  onClearFault: () => void;
}

export default function LogsTab({ events, mqttMessages, showMqttMessages, alerts, commands, userHistory = [], canControl, busy, onClearFault }: LogsTabProps) {
  const [rowFilter, setRowFilter] = useState<"all" | "1" | "2" | "3">("all");
  const [mqttFilter, setMqttFilter] = useState<"all" | "data" | "events" | "status">("all");

  const filteredEvents = useMemo(() => {
    if (rowFilter === "all") return events;
    return events.filter((e) => String(e.row) === rowFilter);
  }, [events, rowFilter]);
  const filteredMqttMessages = mqttFilter === "all"
    ? mqttMessages
    : mqttMessages.filter((message) => message.topic.endsWith(`/${mqttFilter}`));

  return (
    <div className="space-y-5">
      {showMqttMessages && (
        <section className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-800">Tin nhắn MQTT thiết bị gửi lên</h2>
              <p className="text-xs text-slate-500">50 tin gần nhất của thiết bị đang chọn; hiển thị payload nhận được kể cả khi JSON lỗi (tối đa 8192 byte/tin). Làm mới mỗi 30 giây.</p>
            </div>
            <select value={mqttFilter} onChange={(event) => setMqttFilter(event.target.value as typeof mqttFilter)}
              aria-label="Lọc tin nhắn MQTT" className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700">
              <option value="all">Tất cả topic</option>
              <option value="data">Dữ liệu /data</option>
              <option value="events">Sự kiện /events</option>
              <option value="status">Trạng thái /status</option>
            </select>
          </div>
          {filteredMqttMessages.length === 0 ? (
            <p className="py-5 text-center text-xs text-slate-500">Chưa có tin nhắn MQTT nào trong danh sách gần đây.</p>
          ) : (
            <div className="space-y-2 max-h-[34rem] overflow-y-auto">
              {filteredMqttMessages.map((message) => (
                <details key={message.id} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                  <summary className="cursor-pointer flex flex-wrap items-center gap-2 font-semibold text-slate-700">
                    <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-emerald-800">/{message.topic.split("/").pop()}</span>
                    <span className="font-mono break-all">{message.topic}</span>
                    <span className="ml-auto text-slate-500 tabular-nums">{new Date(message.received_at).toLocaleString("vi-VN")}</span>
                  </summary>
                  <div className="mt-2 text-slate-500">QoS {message.qos} · {message.payload_bytes} byte{message.retained ? " · retained" : ""}{message.truncated ? " · nội dung rút gọn còn 8192 byte" : ""}</div>
                  <pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-all rounded-lg bg-slate-900 p-3 text-[11px] leading-relaxed text-slate-100">{message.payload}</pre>
                </details>
              ))}
            </div>
          )}
        </section>
      )}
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

                const performer = getPerformerForEvent(ev, commands);
                const isStart = ev.type.includes("start") || ev.type === "pump_on";
                const isStop = ev.type.includes("stop") || ev.type === "pump_off";
                const performerLabel = isStart ? "Người bật" : isStop ? "Người tắt" : "Người thực hiện";

                return (
                  <div key={ev.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                    <div className="flex items-start gap-2.5">
                      <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`px-2 py-0.5 rounded-md font-bold ${badgeCls}`}>{meta.label}</span>
                          <span className="font-semibold text-slate-700">{ev.row > 0 ? formatRowName(ev.row) : "Hệ thống"}</span>
                          {performer && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                              <User className="w-3 h-3 text-blue-600" />
                              <span>{performerLabel}: <span className="font-bold text-blue-900">{performer}</span></span>
                            </span>
                          )}
                        </div>
                        <p className="text-slate-500 mt-1">
                          {ev.reason || meta.hint}
                          {performer && (
                            <span className="text-blue-600 font-medium ml-1.5">
                              ({performerLabel}: <span className="font-semibold text-blue-800">{performer}</span>)
                            </span>
                          )}
                        </p>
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
          <h2 className="text-sm font-bold text-slate-800 mb-1">Lịch sử lệnh điều khiển</h2>
          <p className="text-xs text-slate-500 mb-4">Các lệnh tưới và tài khoản thực hiện</p>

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
                  <div className="flex items-center justify-between text-[11px] text-slate-500 mt-1.5 tabular-nums">
                    <span>Người thực hiện: <strong className="text-emerald-700">{cmd.performer_name || "Hệ thống"}</strong></span>
                    <span className="text-slate-400">{new Date(cmd.created_at).toLocaleString("vi-VN")}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* LỊCH SỬ HOẠT ĐỘNG TÀI KHOẢN & ĐĂNG NHẬP */}
      {userHistory && userHistory.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs">
          <h2 className="text-sm font-bold text-slate-800 mb-1">Nhật ký đăng nhập &amp; Thao tác tài khoản</h2>
          <p className="text-xs text-slate-500 mb-3">Lịch sử đăng nhập, tạo, sửa quyền và xóa tài khoản của người dùng</p>

          <div className="divide-y divide-slate-100 border border-slate-200/70 rounded-xl overflow-hidden bg-slate-50/40">
            {userHistory.slice(0, 30).map((h) => (
              <div key={h.id} className="p-3 flex items-start justify-between gap-3 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className={`px-2 py-0.5 rounded-md font-bold text-[10px] ${
                      h.event_type === "USER_LOGIN"
                        ? "bg-sky-100 text-sky-800"
                        : h.event_type === "USER_CREATE"
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-200 text-slate-800"
                    }`}>
                      {h.event_type === "USER_LOGIN" ? "ĐĂNG NHẬP" : h.event_type === "USER_CREATE" ? "TẠO TÀI KHOẢN" : h.event_type}
                    </span>
                    <span className="font-semibold text-slate-700">{h.performer_name || "Tài khoản"}</span>
                  </div>
                  <p className="text-slate-600 mt-1 text-[11px]">{h.description}</p>
                </div>
                <div className="text-[11px] text-slate-400 shrink-0 tabular-nums text-right">
                  {h.timestamp ? new Date(h.timestamp).toLocaleString("vi-VN") : "—"}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
