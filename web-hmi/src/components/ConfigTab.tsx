import React, { useEffect, useState } from "react";
import { Clock, Download, FileSpreadsheet, Lock, RefreshCw, RotateCcw, Save, Server, ShieldCheck, Wifi } from "lucide-react";
import type { SystemConfig, UserAccount, UserRole } from "../types";
import { DEFAULT_CONFIG } from "../types";
import UserManagementPanel from "./UserManagementPanel";

interface ConfigTabProps {
  config: SystemConfig;
  confirmControl: boolean;
  rtcTime?: string | null;
  canControl: boolean;
  canConfigStm32: boolean;
  effectiveRole: UserRole;
  isLive: boolean;
  currentUsername?: string | null;
  busy: boolean;
  wsConnected?: boolean;
  rssiDbm?: number | null;
  lastSeenText?: string | null;
  deviceId?: string;
  deviceName?: string;
  deviceStatus?: string;
  onSaveDeviceName: (name: string) => Promise<void>;
  onChangeConfirmControl: (next: boolean) => void;
  onChange: React.Dispatch<React.SetStateAction<SystemConfig>>;
  onSave: () => void;
  onSyncRtc?: () => void;
  onFetchUsers: () => Promise<UserAccount[]>;
  onCreateUser: (payload: { username: string; name: string; password: string; role: UserRole }) => Promise<UserAccount>;
  onUpdateUser: (userId: string, payload: { role?: UserRole; password?: string }) => Promise<UserAccount>;
  onDeleteUser: (userId: string) => Promise<void>;
  onNotify: (msg: string) => void;
  onOpenCsvExport?: () => void;
  apiUrl?: string;
}

export default function ConfigTab({
  config,
  confirmControl,
  rtcTime,
  canControl,
  canConfigStm32,
  effectiveRole,
  isLive,
  currentUsername,
  busy,
  wsConnected,
  rssiDbm,
  lastSeenText,
  deviceId,
  deviceName,
  deviceStatus,
  onSaveDeviceName,
  onChangeConfirmControl,
  onChange,
  onSave,
  onSyncRtc,
  onFetchUsers,
  onCreateUser,
  onUpdateUser,
  onDeleteUser,
  onNotify,
  onOpenCsvExport,
  apiUrl,
}: ConfigTabProps) {
  const apiBase = apiUrl || (typeof window !== "undefined" ? window.location.origin : "");
  const [editedDeviceName, setEditedDeviceName] = useState(deviceName ?? "");
  const [savingDeviceName, setSavingDeviceName] = useState(false);
  useEffect(() => setEditedDeviceName(deviceName ?? ""), [deviceId, deviceName]);

  const saveDeviceName = async () => {
    const name = editedDeviceName.trim();
    if (!name || name.length > 255) {
      onNotify("Tên thiết bị phải có từ 1 đến 255 ký tự.");
      return;
    }
    setSavingDeviceName(true);
    try {
      await onSaveDeviceName(name);
    } catch (error) {
      onNotify(error instanceof Error ? error.message : "Không lưu được tên thiết bị.");
    } finally {
      setSavingDeviceName(false);
    }
  };

  const [backupFiles, setBackupFiles] = useState<{
    filename: string;
    size_bytes: number;
    size_formatted: string;
    modified_at: string;
    download_url: string;
  }[]>([]);
  const [loadingBackups, setLoadingBackups] = useState(false);
  const [generatingToday, setGeneratingToday] = useState(false);

  const backupDownloadName = (filename: string) => {
    const match = filename.match(/^tuoi_cay_.+_(\d{4}-\d{2}-\d{2})\.csv$/i);
    return match ? `Tuoi_cay_${match[1]}.csv` : filename;
  };

  const downloadBackup = async (file: { filename: string; download_url: string }) => {
    try {
      const response = await fetch(`${apiBase.replace(/\/+$/, "")}/backups/${encodeURIComponent(file.filename)}?v=${Date.now()}`, { cache: "no-store" });
      if (!response.ok) throw new Error(`Không tải được file CSV (HTTP ${response.status}).`);
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = backupDownloadName(file.filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Không tải được file CSV.");
    }
  };

  const fetchBackups = async () => {
    setLoadingBackups(true);
    try {
      const res = await fetch(`${apiBase.replace(/\/+$/, "")}/backups?t=${Date.now()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setBackupFiles(data || []);
      }
    } catch {
      // Bỏ qua lỗi kết nối
    } finally {
      setLoadingBackups(false);
    }
  };

  useEffect(() => {
    if (isLive) {
      fetchBackups();
    }
  }, [isLive, apiBase]);

  const handleGenerateToday = async () => {
    setGeneratingToday(true);
    try {
      const res = await fetch(`${apiBase}/backups/generate_today`, { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        await fetchBackups();
        onNotify(`Đã cập nhật ${data.files_created?.length || 0} file CSV (${(data.files_created || []).reduce((total: number, file: { records_count?: number }) => total + (file.records_count || 0), 0)} bản ghi).`);
      } else {
        onNotify("Lỗi khi kích hoạt sao lưu hôm nay.");
      }
    } catch (e: any) {
      onNotify(`Không thể kết nối máy chủ: ${e.message}`);
    } finally {
      setGeneratingToday(false);
    }
  };

  const formatTime = (idx: 0 | 1) =>
    `${String(config.scheduleHour[idx]).padStart(2, "0")}:${String(config.scheduleMinute[idx]).padStart(2, "0")}`;

  const updateSchedule = (idx: 0 | 1, value: string) => {
    const [h, m] = value.split(":").map(Number);
    if (Number.isNaN(h) || Number.isNaN(m)) return;
    onChange((prev) => {
      const hours: [number, number] = [...prev.scheduleHour] as [number, number];
      const mins: [number, number] = [...prev.scheduleMinute] as [number, number];
      hours[idx] = h;
      mins[idx] = m;
      return { ...prev, scheduleHour: hours, scheduleMinute: mins };
    });
  };

  return (
    <div className="space-y-5">
      {isLive && (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs space-y-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Thông tin thiết bị trong nhật ký Backend</h2>
            <p className="text-xs text-slate-500 mt-1">Tên hiển thị trong danh sách thiết bị và báo cáo. Mã MQTT <strong className="font-mono">{deviceId}</strong> và log cũ không thay đổi.</p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex-1 min-w-[220px] text-xs font-semibold text-slate-700" htmlFor="device-display-name">
              Tên thiết bị
              <input id="device-display-name" type="text" maxLength={255} value={editedDeviceName}
                onChange={(event) => setEditedDeviceName(event.target.value)} disabled={effectiveRole !== "admin" || savingDeviceName}
                placeholder="Ví dụ: stm32_hvnn_test_01"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 disabled:bg-slate-100" />
            </label>
            {effectiveRole === "admin" && (
              <button type="button" onClick={saveDeviceName} disabled={savingDeviceName || !editedDeviceName.trim() || editedDeviceName.trim() === deviceName}
                className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">{savingDeviceName ? "Đang lưu..." : "Lưu tên"}</button>
            )}
          </div>
          {effectiveRole !== "admin" && <p className="text-xs text-slate-500">Chỉ Admin có thể sửa tên thiết bị.</p>}
        </div>
      )}
      {/* Tùy chọn giao diện điều khiển trên Webapp */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-xl bg-emerald-50 border border-emerald-200/80 text-emerald-700 shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900">Hỏi xác nhận trước khi bật/tắt Van &amp; Bơm</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {confirmControl
                ? "Đang BẬT: Khi bấm Mở/Đóng van hoặc Bật/Tắt bơm (chế độ Live) sẽ hiện cửa sổ hỏi lại để tránh bấm nhầm."
                : "Đang TẮT: Bấm van hoặc bơm sẽ gửi lệnh ngay qua MQTT không cần bấm xác nhận (nút E-STOP vẫn luôn hỏi lại)."}
            </p>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={confirmControl}
          onClick={() => onChangeConfirmControl(!confirmControl)}
          className={`inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl border text-xs font-bold transition-colors shrink-0 ${
            confirmControl
              ? "bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100"
              : "bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200/80"
          }`}
        >
          <span
            className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
              confirmControl ? "bg-emerald-600" : "bg-slate-400"
            }`}
          >
            <span
              className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                confirmControl ? "translate-x-4" : "translate-x-1"
              }`}
            />
          </span>
          {confirmControl ? "Đang bật cửa sổ hỏi" : "Đang tắt (gửi ngay)"}
        </button>
      </div>

      {/* Thông tin hạ tầng & Kết nối kỹ thuật */}
      {isLive && (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Server className="w-4 h-4 text-emerald-700" />
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">Thông số kỹ thuật hạ tầng &amp; Đường truyền</h3>
            </div>
            <span className="text-[11px] font-medium text-slate-500">Mã thiết bị: <strong className="font-mono text-slate-700">{deviceId || "stm32_01"}</strong></span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/60 space-y-1">
              <div className="text-[11px] text-slate-500 font-medium">Trình duyệt ↔ Backend (WebSocket)</div>
              <div className="font-bold flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full ${wsConnected ? "bg-emerald-500" : "bg-slate-400"}`} />
                <span className={wsConnected ? "text-emerald-700" : "text-slate-600"}>{wsConnected ? "Đã nối Backend" : "Chưa nối Backend"}</span>
              </div>
              <div className="text-[10px] text-slate-500">Thiết bị: {deviceStatus === "online" ? "đang kết nối" : deviceStatus === "offline" ? "mất kết nối" : "đang chờ trạng thái"}</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/60 space-y-1">
              <div className="text-[11px] text-slate-500 font-medium">Cường độ sóng 4G LTE</div>
              <div className="font-bold text-slate-800 flex items-center gap-1.5">
                <Wifi className="w-3.5 h-3.5 text-emerald-600" />
                <span>{rssiDbm != null ? `${rssiDbm} dBm` : "Chưa có dữ liệu"}</span>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/60 space-y-1">
              <div className="text-[11px] text-slate-500 font-medium">Gói tin gần nhất</div>
              <div className="font-bold text-slate-800 tabular-nums">
                {lastSeenText || "Chưa nhận dữ liệu"}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/60 space-y-1">
              <div className="text-[11px] text-slate-500 font-medium">Máy chủ MQTT Broker</div>
              <div className="font-bold text-slate-800 truncate" title="EMQX Cloud TLS Port 8883">
                EMQX Cloud (TLS 8883)
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-xs space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <h2 className="text-base font-bold text-slate-900">Thông số điều khiển &amp; Hiệu chuẩn</h2>
          <p className="text-xs text-slate-500">
            Thông số được gửi qua MQTT và lưu vào bộ nhớ Flash/NVS để chạy độc lập kể cả khi mất mạng 4G.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {rtcTime && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold tabular-nums">
              <Clock className="w-3.5 h-3.5 text-slate-500" /> RTC: {rtcTime}
            </span>
          )}
          {onSyncRtc && (
            <button
              type="button"
              disabled={!canControl || busy}
              onClick={onSyncRtc}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold disabled:opacity-40"
              title="Gửi giờ hiện tại xuống module đồng hồ DS3231 trên STM32"
            >
              <Clock className="w-3.5 h-3.5" /> Đồng bộ giờ DS3231
            </button>
          )}
          <button
            type="button"
            disabled={!canConfigStm32 || busy}
            onClick={() => onChange(DEFAULT_CONFIG)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold disabled:opacity-40"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Mặc định
          </button>
          <button
            type="button"
            disabled={!canConfigStm32 || busy}
            onClick={onSave}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold disabled:opacity-40"
          >
            <Save className="w-3.5 h-3.5" /> Lưu &amp; Gửi thông số
          </button>
        </div>
      </div>

      {!canConfigStm32 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-900 flex items-center gap-2">
          <Lock className="w-4 h-4 shrink-0 text-amber-700" />
          <span>
            {effectiveRole === "user"
              ? "Tài khoản bậc User chỉ được điều khiển tưới (Mở van, Bật bơm, AUTO/THỦ CÔNG, RTC). Cần quyền Admin để chỉnh và gửi thông số cài đặt."
              : "Tài khoản bậc Guest chỉ có quyền xem thông số cài đặt kỹ thuật."}
          </span>
        </div>
      )}

      <fieldset disabled={!canConfigStm32} className="space-y-6 disabled:opacity-75">
      {/* 3 cột thông số 3 hàng */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 text-xs">
        {/* Hàng A */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          <h3 className="text-sm font-bold text-slate-800">Hàng A — Hẹn giờ cố định</h3>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-slate-600 font-semibold block mb-1">Lịch lần 1:</span>
              <input
                type="time"
                value={formatTime(0)}
                onChange={(e) => updateSchedule(0, e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
              />
            </label>
            <label className="block">
              <span className="text-slate-600 font-semibold block mb-1">Lịch lần 2:</span>
              <input
                type="time"
                value={formatTime(1)}
                onChange={(e) => updateSchedule(1, e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-slate-600 font-semibold block mb-1">Tiêu chí đóng van theo lịch:</span>
            <select
              value={config.row1Mode}
              onChange={(e) => onChange((p) => ({ ...p, row1Mode: e.target.value as "volume" | "duration" }))}
              className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white font-medium"
            >
              <option value="volume">Cấp đủ thể tích V (Lít) — YF-S201</option>
              <option value="duration">Mở trong N giây cố định</option>
            </select>
          </label>

          {config.row1Mode === "duration" ? (
            <label className="block">
              <span className="text-slate-600 font-semibold block mb-1">Thời gian mở van N (giây):</span>
              <input
                type="number"
                min={1}
                value={config.row1DurationSec}
                onChange={(e) => onChange((p) => ({ ...p, row1DurationSec: Number(e.target.value) }))}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white tabular-nums"
              />
            </label>
          ) : (
            <label className="block">
              <span className="text-slate-600 font-semibold block mb-1">Thể tích mục tiêu V (Lít):</span>
              <input
                type="number"
                step="0.1"
                min={0.1}
                value={config.targetL[0]}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  onChange((p) => ({ ...p, targetL: [val, p.targetL[1], p.targetL[2]] }));
                }}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white tabular-nums"
              />
            </label>
          )}

          <label className="block">
            <span className="text-slate-600 font-semibold block mb-1">Giới hạn mở van tối đa (giây):</span>
            <input
              type="number"
              min={5}
              value={config.maxSeconds[0]}
              onChange={(e) => {
                const val = Number(e.target.value);
                onChange((p) => ({ ...p, maxSeconds: [val, p.maxSeconds[1], p.maxSeconds[2]] }));
              }}
              className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white tabular-nums"
            />
          </label>
        </div>

        {/* Hàng B */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          <h3 className="text-sm font-bold text-slate-800">Hàng B — Theo độ ẩm đất</h3>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-slate-600 font-semibold block mb-1">Ngưỡng bật Low (%):</span>
              <input
                type="number"
                value={config.low[0]}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  onChange((p) => ({ ...p, low: [val, p.low[1]] }));
                }}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-slate-600 font-semibold block mb-1">Ngưỡng ngắt High (%):</span>
              <input
                type="number"
                value={config.high[0]}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  onChange((p) => ({ ...p, high: [val, p.high[1]] }));
                }}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white tabular-nums"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-slate-600 font-semibold block mb-1">Thể tích tối đa mỗi đợt (Lít):</span>
            <input
              type="number"
              step="0.1"
              value={config.targetL[1]}
              onChange={(e) => {
                const val = Number(e.target.value);
                onChange((p) => ({ ...p, targetL: [p.targetL[0], val, p.targetL[2]] }));
              }}
              className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white tabular-nums"
            />
          </label>

          <label className="block">
            <span className="text-slate-600 font-semibold block mb-1">Khoảng nghỉ giữa 2 lần tưới (giây):</span>
            <input
              type="number"
              value={config.soakSeconds[0]}
              onChange={(e) => {
                const val = Number(e.target.value);
                onChange((p) => ({ ...p, soakSeconds: [val, p.soakSeconds[1]] }));
              }}
              className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white tabular-nums"
            />
          </label>

          <label className="block">
            <span className="text-slate-600 font-semibold block mb-1">Giới hạn mở van tối đa (giây):</span>
            <input
              type="number"
              value={config.maxSeconds[1]}
              onChange={(e) => {
                const val = Number(e.target.value);
                onChange((p) => ({ ...p, maxSeconds: [p.maxSeconds[0], val, p.maxSeconds[2]] }));
              }}
              className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white tabular-nums"
            />
          </label>
        </div>

        {/* Hàng C */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          <h3 className="text-sm font-bold text-slate-800">Hàng C — Đa cảm biến (VPD)</h3>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-slate-600 font-semibold block mb-1">Ngưỡng bật cơ sở (%):</span>
              <input
                type="number"
                value={config.low[1]}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  onChange((p) => ({ ...p, low: [p.low[0], val] }));
                }}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-slate-600 font-semibold block mb-1">Ngưỡng ngắt cơ sở (%):</span>
              <input
                type="number"
                value={config.high[1]}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  onChange((p) => ({ ...p, high: [p.high[0], val] }));
                }}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white tabular-nums"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-slate-600 font-semibold block mb-1">Thể tích max (Lít):</span>
              <input
                type="number"
                step="0.1"
                value={config.targetL[2]}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  onChange((p) => ({ ...p, targetL: [p.targetL[0], p.targetL[1], val] }));
                }}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-slate-600 font-semibold block mb-1">Ngưỡng VPD nóng (kPa):</span>
              <input
                type="number"
                step="0.1"
                value={config.vpdHot}
                onChange={(e) => onChange((p) => ({ ...p, vpdHot: Number(e.target.value) }))}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white tabular-nums"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-slate-600 font-semibold block mb-1">Bù ngưỡng ẩm (+%):</span>
              <input
                type="number"
                value={config.vpdThresholdBoost}
                onChange={(e) => onChange((p) => ({ ...p, vpdThresholdBoost: Number(e.target.value) }))}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-slate-600 font-semibold block mb-1">Hệ số tăng nước:</span>
              <input
                type="number"
                step="0.05"
                value={config.vpdVolumeBoost}
                onChange={(e) => onChange((p) => ({ ...p, vpdVolumeBoost: Number(e.target.value) }))}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white tabular-nums"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-slate-600 font-semibold block mb-1">Nghỉ thấm (giây):</span>
              <input
                type="number"
                value={config.soakSeconds[1]}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  onChange((p) => ({ ...p, soakSeconds: [p.soakSeconds[0], val] }));
                }}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-slate-600 font-semibold block mb-1">Mở tối đa (giây):</span>
              <input
                type="number"
                value={config.maxSeconds[2]}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  onChange((p) => ({ ...p, maxSeconds: [p.maxSeconds[0], p.maxSeconds[1], val] }));
                }}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white tabular-nums"
              />
            </label>
          </div>
        </div>
      </div>

      {/* Hiệu chuẩn ADC 4 cảm biến đất + Phao */}
      <details className="rounded-xl border border-slate-200 bg-slate-50/50 p-4" open>
        <summary className="text-xs font-bold text-slate-800 cursor-pointer select-none">
          Hiệu chuẩn ADC 12-bit (4 cảm biến độ ẩm đất) &amp; Công tắc phao bồn nước
        </summary>
        <div className="mt-4 grid grid-cols-1 lg:grid-cols-5 gap-3 text-xs">
          {[
            { idx: 0, label: "S1 (Chậu B-1)" },
            { idx: 1, label: "S2 (Chậu B-3)" },
            { idx: 2, label: "S3 (Chậu C-1)" },
            { idx: 3, label: "S4 (Chậu C-3)" },
          ].map(({ idx, label }) => (
            <div key={idx} className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
              <div className="font-bold text-slate-700">{label}</div>
              <label className="block">
                <span className="text-[11px] text-slate-500">ADC Khô (0%):</span>
                <input
                  type="number"
                  min={0}
                  max={4095}
                  value={config.soilDry[idx]}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    onChange((p) => {
                      const next = [...p.soilDry] as [number, number, number, number];
                      next[idx] = val;
                      return { ...p, soilDry: next };
                    });
                  }}
                  className="w-full mt-0.5 px-2 py-1.5 rounded-lg border border-slate-300 tabular-nums"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-slate-500">ADC Ướt (100%):</span>
                <input
                  type="number"
                  min={0}
                  max={4095}
                  value={config.soilWet[idx]}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    onChange((p) => {
                      const next = [...p.soilWet] as [number, number, number, number];
                      next[idx] = val;
                      return { ...p, soilWet: next };
                    });
                  }}
                  className="w-full mt-0.5 px-2 py-1.5 rounded-lg border border-slate-300 tabular-nums"
                />
              </label>
            </div>
          ))}

          <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
            <div className="font-bold text-slate-700">Phao bồn &amp; Lưu lượng</div>
            <label className="block">
              <span className="text-[11px] text-slate-500">Mức logic khi bồn cạn:</span>
              <select
                value={config.floatLowLevel ? "low" : "high"}
                onChange={(e) => onChange((p) => ({ ...p, floatLowLevel: e.target.value === "low" }))}
                className="w-full mt-0.5 px-2 py-1.5 rounded-lg border border-slate-300 bg-white"
              >
                <option value="low">Mức LOW (đóng GND)</option>
                <option value="high">Mức HIGH (hở mạch)</option>
              </select>
            </label>
            <label className="block">
              <span className="text-[11px] text-slate-500">Trễ kiểm tra mất dòng (giây):</span>
              <input
                type="number"
                min={1}
                max={30}
                value={config.noFlowDelaySec ?? DEFAULT_CONFIG.noFlowDelaySec}
                onChange={(e) => onChange((p) => ({ ...p, noFlowDelaySec: Number(e.target.value) }))}
                className="w-full mt-0.5 px-2 py-1.5 rounded-lg border border-slate-300 tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-[11px] text-slate-500">Hệ số YF-S201 (xung/Lít A,B,C):</span>
              <input
                type="number"
                min={100}
                max={2000}
                value={(config.flowCalPulsesPerL ?? DEFAULT_CONFIG.flowCalPulsesPerL)[0]}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  onChange((p) => ({ ...p, flowCalPulsesPerL: [val, val, val] }));
                }}
                className="w-full mt-0.5 px-2 py-1.5 rounded-lg border border-slate-300 tabular-nums"
              />
            </label>
          </div>
        </div>
      </details>
      </fieldset>
      </div>

      <UserManagementPanel
        enabled={effectiveRole === "admin"}
        isLive={isLive}
        currentUsername={currentUsername}
        onFetchUsers={onFetchUsers}
        onCreateUser={onCreateUser}
        onUpdateUser={onUpdateUser}
        onDeleteUser={onDeleteUser}
        onNotify={onNotify}
      />

      {/* KHỐI SAO LƯU DỮ LIỆU CSV & GOOGLE DRIVE */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-4 sm:p-5 shadow-xs space-y-4 transition-colors">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-800 flex items-center justify-center text-emerald-700 dark:text-emerald-400">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                Sao lưu Google Drive
              </h3>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenCsvExport && (
              <button
                type="button"
                onClick={onOpenCsvExport}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors cursor-pointer shadow-xs"
              >
                <Download className="w-3.5 h-3.5 text-emerald-600" />
                Xuất CSV theo khoảng thời gian
              </button>
            )}
            <button
              type="button"
              disabled={generatingToday}
              onClick={handleGenerateToday}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-all cursor-pointer shadow-xs disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${generatingToday ? "animate-spin" : ""}`} />
              {generatingToday ? "Đang xuất CSV..." : "Sao lưu dữ liệu hôm nay ngay"}
            </button>
          </div>
        </div>

        {/* Danh sách các file CSV đã lưu tự động */}
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Danh sách các file CSV đã lưu tự động:
            </span>
            <button
              type="button"
              onClick={fetchBackups}
              className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" /> Làm mới danh sách
            </button>
          </div>

          {loadingBackups ? (
            <div className="text-center py-4 text-xs text-slate-400">Đang tải danh sách file...</div>
          ) : backupFiles.length === 0 ? (
            <div className="p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500 dark:text-slate-400">
              Chưa có file sao lưu nào được tạo. Bấm nút <strong>"Sao lưu dữ liệu hôm nay ngay"</strong> ở trên để tạo file đầu tiên.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden bg-white dark:bg-slate-800/40">
              {backupFiles.map((f) => (
                <div key={f.filename} className="p-2.5 sm:px-3 sm:py-2 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0 flex items-center gap-2">
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="font-bold text-slate-800 dark:text-slate-200 break-all text-xs">
                      {backupDownloadName(f.filename)}
                    </span>
                    <span className="text-[11px] text-slate-400 shrink-0">({f.size_formatted})</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] text-slate-400 hidden sm:inline">{f.modified_at}</span>
                    <button
                      type="button"
                      disabled={generatingToday || loadingBackups}
                      onClick={() => downloadBackup(f)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/80 hover:bg-emerald-100 dark:hover:bg-emerald-900 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold transition-colors cursor-pointer"
                    >
                      <Download className="w-3 h-3" /> Tải về
                    </button>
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
