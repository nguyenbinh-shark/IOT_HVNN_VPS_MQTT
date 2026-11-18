import React,{ useEffect,useState } from "react";
import {
  Check,
  Clock,
  Copy,
  Cpu,
  Download,
  Droplets,
  Edit2,
  ExternalLink,
  FileSpreadsheet,
  FolderOpen,
  Lock,
  RefreshCw,
  RotateCcw,
  Save,
  Server,
  ShieldCheck,
  Sun,
  Trash2,
  Wifi,
  X,
} from "lucide-react";
import type { DeviceInfo,SystemConfig,TelemetrySample,UserAccount,UserRole } from "../types";
import { DEFAULT_CONFIG } from "../types";
import type { BackendApi } from "../services/api";
import UserManagementPanel from "./UserManagementPanel";
import { formatScheduleTime,MAX_ROW_A_SCHEDULES,resizeSchedule,scheduleError } from "../utils/rowASchedule";

interface ConfigTabProps {
  api?: BackendApi;
  config: SystemConfig;
  sample?: TelemetrySample|null;
  confirmControl: boolean;
  rtcTime?: string|null;
  canControl: boolean;
  canConfigStm32: boolean;
  effectiveRole: UserRole;
  isLive: boolean;
  currentUsername?: string|null;
  busy: boolean;
  wsConnected?: boolean;
  rssiDbm?: number|null;
  lastSeenText?: string|null;
  deviceId?: string;
  deviceName?: string;
  deviceStatus?: string;
  devices?: DeviceInfo[];
  onSelectDevice?: (deviceId: string) => void;
  onSaveDeviceName: (name: string) => Promise<void>;
  onUpdateDeviceName?: (deviceId: string,name: string) => Promise<void>;
  onDeleteDevice?: (deviceId: string) => Promise<void>;
  onChangeConfirmControl: (next: boolean) => void;
  onChange: React.Dispatch<React.SetStateAction<SystemConfig>>;
  onSave: () => void;
  onSyncRtc?: () => void;
  onFetchUsers: () => Promise<UserAccount[]>;
  onCreateUser: (payload: { username: string; name: string; password: string; role: UserRole }) => Promise<UserAccount>;
  onUpdateUser: (userId: string,payload: { role?: UserRole; password?: string }) => Promise<UserAccount>;
  onDeleteUser: (userId: string) => Promise<void>;
  onNotify: (msg: string) => void;
  onOpenCsvExport?: () => void;
  apiUrl?: string;
}

export default function ConfigTab({
  api,
  config,
  sample,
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
  devices=[],
  onSelectDevice,
  onSaveDeviceName,
  onUpdateDeviceName,
  onDeleteDevice,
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
  const apiBase=apiUrl||(typeof window!=="undefined"? window.location.origin:"");
  const canEditDevice=effectiveRole==="admin"||effectiveRole==="user";
  const [editedDeviceName,setEditedDeviceName]=useState(deviceName??"");
  const [savingDeviceName,setSavingDeviceName]=useState(false);

  // Chỉnh sửa tên từng thiết bị trong danh sách
  const [editingDeviceId,setEditingDeviceId]=useState<string|null>(null);
  const [editingDeviceNameDraft,setEditingDeviceNameDraft]=useState<string>("");
  const [savingDeviceId,setSavingDeviceId]=useState<string|null>(null);

  useEffect(() => setEditedDeviceName(deviceName??""),[deviceId,deviceName]);

  const saveDeviceName=async () => {
    const name=editedDeviceName.trim();
    if(!name||name.length>255) {
      onNotify("Tên thiết bị phải có từ 1 đến 255 ký tự.");
      return;
    }
    setSavingDeviceName(true);
    try {
      if(deviceId&&onUpdateDeviceName) {
        await onUpdateDeviceName(deviceId,name);
      } else {
        await onSaveDeviceName(name);
      }
    } catch(error) {
      onNotify(error instanceof Error? error.message:"Không lưu được tên thiết bị.");
    } finally {
      setSavingDeviceName(false);
    }
  };

  const startEditDevice=(dev: DeviceInfo) => {
    setEditingDeviceId(dev.id);
    setEditingDeviceNameDraft(dev.name||dev.id);
  };

  const handleSaveItemName=async (targetId: string) => {
    const name=editingDeviceNameDraft.trim();
    if(!name||name.length>255) {
      onNotify("Tên thiết bị phải có từ 1 đến 255 ký tự.");
      return;
    }
    setSavingDeviceId(targetId);
    try {
      if(onUpdateDeviceName) {
        await onUpdateDeviceName(targetId,name);
      } else if(targetId===deviceId) {
        await onSaveDeviceName(name);
      }
      setEditingDeviceId(null);
    } catch(error) {
      onNotify(error instanceof Error? error.message:"Không lưu được tên thiết bị.");
    } finally {
      setSavingDeviceId(null);
    }
  };

  const [deletingDeviceId,setDeletingDeviceId]=useState<string|null>(null);

  const handleDeleteItem=async (targetDev: DeviceInfo) => {
    if(!window.confirm(`Bạn có chắc chắn muốn xóa thiết bị "${targetDev.name||targetDev.id}"? Toàn bộ dữ liệu lịch sử của thiết bị sẽ bị xóa vĩnh viễn.`)) {
      return;
    }
    setDeletingDeviceId(targetDev.id);
    try {
      if(onDeleteDevice) {
        await onDeleteDevice(targetDev.id);
      }
    } catch(err) {
      onNotify(err instanceof Error? err.message:"Không xóa được thiết bị.");
    } finally {
      setDeletingDeviceId(null);
    }
  };

  const [backupFiles,setBackupFiles]=useState<{
    filename: string;
    size_bytes: number;
    size_formatted: string;
    modified_at: string;
    download_url: string;
  }[]>([]);
  const [loadingBackups,setLoadingBackups]=useState(false);
  const [generatingToday,setGeneratingToday]=useState(false);

  const parseBackupInfo=(filename: string) => {
    const match=filename.match(/^tuoi_cay_(.+)_(d{4}-d{2}-d{2})\.csv$/i);
    if(match) {
      const devId=match[1];
      const dateStr=match[2];
      const dev=devices.find((d) => d.id===devId);
      return {
        deviceId: devId,
        deviceName: dev?.name||devId,
        date: dateStr,
        displayTitle: `Tuoi_cay_${dateStr}.csv`,
        downloadName: `Tuoi_cay_${devId}_${dateStr}.csv`,
      };
    }
    return {
      deviceId: "",
      deviceName: "",
      date: "",
      displayTitle: filename,
      downloadName: filename,
    };
  };

  const downloadBackup=async (file: { filename: string; download_url: string }) => {
    try {
      if(!api) throw new Error("Chưa kết nối API Backend.");
      const blob=await api.downloadBackupBlob(file.filename);
      const url=URL.createObjectURL(blob);
      const link=document.createElement("a");
      link.href=url;
      link.download=parseBackupInfo(file.filename).downloadName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url),30_000);
    } catch(err) {
      onNotify(err instanceof Error? err.message:"Không tải được file CSV.");
    }
  };

  const fetchBackups=async () => {
    if(!api) return;
    setLoadingBackups(true);
    try {
      const data=await api.getBackups();
      setBackupFiles(data||[]);
    } catch {
      // Bỏ qua lỗi kết nối
    } finally {
      setLoadingBackups(false);
    }
  };

  useEffect(() => {
    if(isLive&&api) {
      fetchBackups();
    }
  },[isLive,api]);

  const handleGenerateToday=async () => {
    if(!api) {
      onNotify("Chưa kết nối API Backend.");
      return;
    }
    setGeneratingToday(true);
    try {
      const data=await api.generateTodayBackup();
      await fetchBackups();
      const totalRecs=(data.files_created||[]).reduce(
        (total: number,file: { records_count?: number }) => total+(file.records_count||0),
        0
      );
      onNotify(`Đã tạo thành công ${data.files_created?.length||0} file CSV sao lưu hôm nay (${totalRecs.toLocaleString()} bản ghi).`);
    } catch(e: any) {
      onNotify(`Lỗi khi kích hoạt sao lưu hôm nay: ${e.message||"Không thể kết nối máy chủ"}`);
    } finally {
      setGeneratingToday(false);
    }
  };

  const rowAScheduleError=scheduleError(config);

  const updateSchedule=(idx: number,value: string) => {
    if(!/^\d{2}:\d{2}$/.test(value)) return;
    const [h,m]=value.split(":").map(Number);
    if(h<0||h>23||m<0||m>59) return;
    onChange((prev) => {
      const hours=[...prev.scheduleHour];
      const mins=[...prev.scheduleMinute];
      hours[idx]=h;
      mins[idx]=m;
      return { ...prev,scheduleHour: hours,scheduleMinute: mins };
    });
  };

  return (
    <div className="space-y-5">

      <section aria-labelledby="daily-settings-title" className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-xs sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-emerald-100 pb-5">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-emerald-700"><Droplets className="h-4 w-4" /> Dùng thường xuyên</span>
            <h2 id="daily-settings-title" className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Lịch tưới &amp; lượng nước</h2>
            <p className="max-w-2xl text-sm leading-relaxed text-slate-600">Chỉnh giờ tưới, lượng nước và ngưỡng ẩm cho từng hàng, rồi bấm Lưu &amp; Gửi thông số.</p>
            {deviceId&&<p className="text-sm text-slate-500">Thiết bị đang chọn: <strong className="text-slate-800">{deviceName||deviceId}</strong></p>}
          </div>
          <button type="button" disabled={!canConfigStm32||busy||!!rowAScheduleError} onClick={onSave}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-3 text-base font-bold text-white shadow-xs hover:bg-emerald-800 disabled:opacity-40 sm:w-auto">
            <Save className="h-5 w-5" /> {busy? "Đang gửi...":"Lưu & Gửi thông số"}
          </button>
        </div>
        {!canConfigStm32&&(
          <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-900 flex items-center gap-2">
            <Lock className="w-4 h-4 shrink-0 text-amber-700" />
            <span>
              {effectiveRole==="user"
                ? "Tài khoản bậc User chỉ được điều khiển tưới (Mở van, Bật bơm, AUTO/THỦ CÔNG, RTC). Cần quyền Admin để chỉnh và gửi thông số cài đặt."
                :"Tài khoản bậc Guest chỉ có quyền xem thông số cài đặt kỹ thuật."}
            </span>
          </div>
        )}


        <fieldset disabled={!canConfigStm32} className="disabled:opacity-75">
          {/* 3 cột thông số 3 hàng */}
          <div data-settings-grid className="grid grid-cols-1 xl:grid-cols-3 gap-4 sm:gap-5 text-sm">
            {/* Hàng A */}
            <div data-settings-row="A" className="rounded-2xl border border-emerald-200/80 bg-emerald-50/30 p-4 sm:p-5 space-y-4">
              <div className="flex items-center gap-3 border-b border-emerald-100 pb-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-700 text-lg font-bold text-white">A</span>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Hàng A — Lịch tưới</h3>
                  <p className="mt-0.5 text-xs text-slate-500">Tưới theo các mốc giờ trong ngày</p>
                </div>
              </div>

              <label className="block">
                <span className="text-slate-600 font-semibold block mb-1">Số lần tưới trong ngày:</span>
                <select
                  value={config.scheduleHour.length}
                  onChange={(e) => onChange((prev) => ({ ...prev,...resizeSchedule(prev,Number(e.target.value)) }))}
                  className="w-full min-h-12 px-3 py-2.5 text-base rounded-xl border border-slate-300 bg-white font-medium"
                >
                  {Array.from({ length: MAX_ROW_A_SCHEDULES },(_,i) => (
                    <option key={i+1} value={i+1}>{i+1} lần/ngày</option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-3">
                {config.scheduleHour.map((_,idx) => (
                  <label key={idx} className="block min-w-0">
                    <span className="text-slate-600 font-semibold block mb-1">Lịch lần {idx+1}:</span>
                    <input
                      type="time"
                      required
                      value={formatScheduleTime(config,idx)}
                      onChange={(e) => updateSchedule(idx,e.target.value)}
                      className="w-full min-w-0 min-h-12 px-3 py-2.5 text-base rounded-xl border border-slate-300 bg-white"
                    />
                  </label>
                ))}
              </div>
              <p className="text-[11px] text-slate-500">Lặp lại hằng ngày theo đồng hồ RTC của thiết bị, khi ở chế độ AUTO. Mỗi mốc giờ chỉ tưới một lần.</p>
              {config.scheduleHour.length>2&&<p className="text-[11px] text-amber-700">Lịch từ lần thứ 3 cần firmware STM32 đã cập nhật hỗ trợ nhiều lần tưới.</p>}
              {rowAScheduleError&&<p role="alert" className="text-xs text-red-600">{rowAScheduleError}</p>}

              <label className="block">
                <span className="text-slate-600 font-semibold block mb-1">Tiêu chí đóng van theo lịch:</span>
                <select
                  value={config.row1Mode}
                  onChange={(e) => onChange((p) => ({ ...p,row1Mode: e.target.value as "volume"|"duration" }))}
                  className="w-full min-h-12 px-3 py-2.5 text-base rounded-xl border border-slate-300 bg-white font-medium"
                >
                  <option value="volume">Tưới theo lượng nước cài đặt (lít)</option>
                  <option value="duration">Mở trong N giây cố định</option>
                </select>
              </label>

              {config.row1Mode==="duration"? (
                <label className="block">
                  <span className="text-slate-600 font-semibold block mb-1">Thời gian mở van N (giây):</span>
                  <input
                    type="number"
                    min={1}
                    value={config.row1DurationSec}
                    onChange={(e) => onChange((p) => ({ ...p,row1DurationSec: Number(e.target.value) }))}
                    className="w-full min-h-12 px-3 py-2.5 text-base rounded-xl border border-slate-300 bg-white tabular-nums"
                  />
                </label>
              ):(
                <label className="block">
                  <span className="text-slate-600 font-semibold block mb-1">Thể tích mục tiêu V (Lít):</span>
                  <input
                    type="number"
                    step="0.1"
                    min={0.1}
                    value={config.targetL[0]}
                    onChange={(e) => {
                      const val=Number(e.target.value);
                      onChange((p) => ({ ...p,targetL: [val,p.targetL[1],p.targetL[2]] }));
                    }}
                    className="w-full min-h-12 px-3 py-2.5 text-base rounded-xl border border-slate-300 bg-white tabular-nums"
                  />
                </label>
              )}


            </div>

            {/* B dùng độ ẩm đất; C dùng ngưỡng cơ sở kết hợp bù khí hậu. */}
            {([
              { row: "B", moistureIndex: 0, volumeIndex: 1, subtitle: "Độ ẩm đất · Cảm biến B-1 và B-3" },
              { row: "C", moistureIndex: 1, volumeIndex: 2, subtitle: "Độ ẩm đất + nhiệt độ + độ ẩm không khí" },
            ] as const).map(({ row, moistureIndex, volumeIndex, subtitle }) => (
              <div key={row} data-settings-row={row} className={`flex min-w-0 flex-col rounded-2xl border p-4 sm:p-5 ${row === "C" ? "border-sky-200 bg-sky-50/30" : "border-emerald-200/80 bg-emerald-50/30"}`}>
                <div className={`flex items-center gap-3 border-b pb-4 ${row === "C" ? "border-sky-100" : "border-emerald-100"}`}>
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg font-bold text-white ${row === "C" ? "bg-sky-700" : "bg-emerald-700"}`}>{row}</span>
                  <div className="min-w-0">
                    <h3 className="text-lg font-bold text-slate-900">{row === "C" ? "Hàng C — Đa cảm biến" : "Hàng B — Độ ẩm đất"}</h3>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{subtitle}</p>
                  </div>
                </div>

                <p className="mb-3 mt-5 text-xs font-semibold text-slate-500">{row === "C" ? "Ngưỡng độ ẩm cơ sở" : "Ngưỡng độ ẩm đất"}</p>
                <div className="grid grid-cols-2 gap-3">
                  <label className="min-w-0 rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                    <span className="block text-xs font-bold text-amber-900">Bắt đầu tưới</span>
                    <span className="mb-3 mt-1 block text-[11px] text-amber-800">Khi độ ẩm dưới</span>
                    <span className="flex items-center gap-1 rounded-lg border border-amber-200 bg-white px-2.5 focus-within:ring-2 focus-within:ring-amber-400">
                      <input
                        aria-label={`Hàng ${row}: bắt đầu tưới khi độ ẩm dưới (%)`}
                        type="number"
                        value={config.low[moistureIndex]}
                        onChange={(e) => onChange((prev) => {
                          const low: [number, number] = [...prev.low];
                          low[moistureIndex] = Number(e.target.value);
                          return { ...prev, low };
                        })}
                        className="min-h-12 w-full min-w-0 bg-transparent py-2 text-2xl font-bold tabular-nums text-slate-900 outline-none"
                      />
                      <span className="text-sm font-semibold text-slate-400">%</span>
                    </span>
                  </label>
                  <label className="min-w-0 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                    <span className="block text-xs font-bold text-emerald-900">Dừng tưới</span>
                    <span className="mb-3 mt-1 block text-[11px] text-emerald-800">Khi độ ẩm đạt</span>
                    <span className="flex items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2.5 focus-within:ring-2 focus-within:ring-emerald-400">
                      <input
                        aria-label={`Hàng ${row}: dừng tưới khi độ ẩm đạt (%)`}
                        type="number"
                        value={config.high[moistureIndex]}
                        onChange={(e) => onChange((prev) => {
                          const high: [number, number] = [...prev.high];
                          high[moistureIndex] = Number(e.target.value);
                          return { ...prev, high };
                        })}
                        className="min-h-12 w-full min-w-0 bg-transparent py-2 text-2xl font-bold tabular-nums text-slate-900 outline-none"
                      />
                      <span className="text-sm font-semibold text-slate-400">%</span>
                    </span>
                  </label>
                </div>

                <label className="mt-4 block rounded-xl border border-slate-200 bg-white p-4">
                  <span className="flex items-center gap-2 text-sm font-semibold text-slate-800"><Droplets className={`h-4 w-4 ${row === "C" ? "text-sky-600" : "text-emerald-600"}`} /> {row === "C" ? "Lượng nước cơ sở mỗi đợt" : "Lượng nước tối đa mỗi đợt"}</span>
                  <span className="mt-3 flex items-center gap-3 rounded-xl border border-slate-300 bg-slate-50 px-3 focus-within:ring-2 focus-within:ring-emerald-400">
                    <input
                      aria-label={`Hàng ${row}: lượng nước ${row === "C" ? "cơ sở" : "tối đa"} mỗi đợt (lít)`}
                      type="number"
                      step="0.1"
                      value={config.targetL[volumeIndex]}
                      onChange={(e) => onChange((prev) => {
                        const targetL: [number, number, number] = [...prev.targetL];
                        targetL[volumeIndex] = Number(e.target.value);
                        return { ...prev, targetL };
                      })}
                      className="min-h-12 w-full min-w-0 bg-transparent py-2 text-2xl font-bold tabular-nums text-slate-900 outline-none"
                    />
                    <span className="shrink-0 text-sm font-semibold text-slate-500">lít / đợt</span>
                  </span>
                </label>

                {row === "C" && (
                  <div data-climate-rule className="mt-4 rounded-xl border border-sky-200 bg-white p-3.5 text-xs">
                    <div className="flex items-center gap-2 font-bold text-sky-900"><Sun className="h-4 w-4" /> Tự điều chỉnh theo khí hậu</div>
                    <p className="mt-1.5 leading-relaxed text-slate-500">VPD thể hiện mức nóng khô của không khí, tính từ nhiệt độ và độ ẩm không khí.</p>
                    <dl className="mt-3 divide-y divide-slate-100">
                      <div className="space-y-1 pb-2.5">
                        <dt className="font-semibold text-slate-700">Thông thường · VPD &lt; {config.vpdHot} kPa</dt>
                        <dd className="leading-relaxed text-slate-500">Ẩm bắt đầu/dừng: <strong className="text-slate-800">{config.low[1]} / {config.high[1]}%</strong> · Nước: <strong className="text-slate-800">{config.targetL[2].toLocaleString("vi-VN", { maximumFractionDigits: 2 })} lít</strong></dd>
                      </div>
                      <div className="space-y-1 pt-2.5">
                        <dt className="font-semibold text-sky-800">Nóng khô · VPD ≥ {config.vpdHot} kPa</dt>
                        <dd className="leading-relaxed text-slate-500">Ẩm bắt đầu/dừng: <strong className="text-sky-900">{config.low[1] + config.vpdThresholdBoost} / {config.high[1] + config.vpdThresholdBoost}%</strong> · Nước: <strong className="text-sky-900">{(config.targetL[2] * (1 + config.vpdVolumeBoost)).toLocaleString("vi-VN", { maximumFractionDigits: 2 })} lít</strong></dd>
                      </div>
                    </dl>
                    <p className="mt-3 text-[11px] leading-relaxed text-slate-500">Minh họa theo thông số đang cài. Khi nóng khô: cộng {config.vpdThresholdBoost} điểm % vào ngưỡng ẩm, tăng {(config.vpdVolumeBoost * 100).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}% lượng nước.</p>
                    <button
                      type="button"
                      onClick={() => {
                        const technical = document.getElementById("technical-settings");
                        const climate = document.getElementById("climate-compensation-settings");
                        if (technical instanceof HTMLDetailsElement) technical.open = true;
                        if (climate instanceof HTMLDetailsElement) {
                          climate.open = true;
                          climate.scrollIntoView({ behavior: "smooth", block: "start" });
                        }
                      }}
                      className="mt-2 inline-flex min-h-10 items-center gap-1.5 font-bold text-sky-800 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
                    >
                      <Edit2 className="h-3.5 w-3.5" /> Xem cấu hình bù khí hậu
                    </button>
                  </div>
                )}

                <p className="mt-auto pt-5 text-xs leading-relaxed text-slate-500">
                  {row === "B"
                    ? "Theo độ ẩm trung bình của hai cảm biến. Dừng khi đạt ngưỡng ẩm hoặc đủ lượng nước cài đặt."
                    : "Hàng C dừng khi đạt ngưỡng ẩm hoặc lượng nước đã bù theo khí hậu; vẫn chịu giới hạn thời gian an toàn."}
                </p>
              </div>
            ))}
          </div>


        </fieldset>
      </section>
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
                :"Đang TẮT: Bấm van hoặc bơm sẽ gửi lệnh ngay qua MQTT không cần bấm xác nhận (nút E-STOP vẫn luôn hỏi lại)."}
            </p>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={confirmControl}
          onClick={() => onChangeConfirmControl(!confirmControl)}
          className={`inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl border text-xs font-bold transition-colors shrink-0 ${confirmControl
              ? "bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100"
              :"bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200/80"
            }`}
        >
          <span
            className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${confirmControl? "bg-emerald-600":"bg-slate-400"
              }`}
          >
            <span
              className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${confirmControl? "translate-x-4":"translate-x-1"
                }`}
            />
          </span>
          {confirmControl? "Đang bật cửa sổ hỏi":"Đang tắt (gửi ngay)"}
        </button>
      </div>

      <details className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <summary className="cursor-pointer text-sm font-bold text-slate-800">
          Dữ liệu &amp; sao lưu
          <span className="mt-1 block text-xs font-normal leading-relaxed text-slate-500">Xuất CSV, mở Google Drive và xem các bản sao lưu khi cần.</span>
        </summary>
        <div className="mt-4 space-y-4">      {/* KHỐI SAO LƯU DỮ LIỆU CSV & GOOGLE DRIVE */}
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
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Lưu trữ tự động dữ liệu chuỗi thời gian ra CSV và đồng bộ lên thư mục đám mây Google Drive.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <a
                  href="https://drive.google.com/drive/folders/16SKU77l-dcnhawxh-SAJGT0E8i2um0QZ?usp=sharing"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/70 hover:bg-emerald-100 dark:hover:bg-emerald-900 text-emerald-800 dark:text-emerald-300 text-xs font-bold transition-colors cursor-pointer shadow-xs"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Mở Google Drive
                </a>
                {onOpenCsvExport&&(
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
                  <RefreshCw className={`w-3.5 h-3.5 ${generatingToday? "animate-spin":""}`} />
                  {generatingToday? "Đang xuất CSV...":"Sao lưu dữ liệu hôm nay ngay"}
                </button>
              </div>
            </div>

            {/* THÔNG TIN THƯ MỤC GOOGLE DRIVE */}
            <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2">
                  <FolderOpen className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    Thư mục lưu trữ sao lưu dữ liệu (Google Drive):
                  </span>
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                    Đang kích hoạt
                  </span>
                </div>
                <div className="pl-6 text-[11px] text-slate-600 dark:text-slate-400 break-all font-mono">
                  <a
                    href="https://drive.google.com/drive/folders/16SKU77l-dcnhawxh-SAJGT0E8i2um0QZ?usp=sharing"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:underline text-emerald-700 dark:text-emerald-400"
                  >
                    https://drive.google.com/drive/folders/16SKU77l-dcnhawxh-SAJGT0E8i2um0QZ?usp=sharing
                  </a>
                </div>
              </div>
              <div className="flex items-center gap-2 pl-6 sm:pl-0 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText("https://drive.google.com/drive/folders/16SKU77l-dcnhawxh-SAJGT0E8i2um0QZ?usp=sharing");
                    onNotify("Đã sao chép liên kết thư mục Google Drive vào bộ nhớ tạm.");
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer transition-colors"
                  title="Sao chép liên kết"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Sao chép link
                </button>
                <a
                  href="https://drive.google.com/drive/folders/16SKU77l-dcnhawxh-SAJGT0E8i2um0QZ?usp=sharing"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-xs cursor-pointer transition-all"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Mở thư mục Drive
                </a>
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

              {loadingBackups? (
                <div className="text-center py-4 text-xs text-slate-400">Đang tải danh sách file...</div>
              ):backupFiles.length===0? (
                <div className="p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500 dark:text-slate-400">
                  Chưa có file sao lưu nào được tạo. Bấm nút <strong>"Sao lưu dữ liệu hôm nay ngay"</strong> ở trên để tạo file đầu tiên.
                </div>
              ):(
                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden bg-white dark:bg-slate-800/40">
                  {backupFiles.map((f) => {
                    const info=parseBackupInfo(f.filename);
                    return (
                      <div key={f.filename} className="p-2.5 sm:px-3 sm:py-2 flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-0 flex items-center gap-2">
                          <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span className="font-bold text-slate-800 dark:text-slate-200 text-xs">
                            {info.displayTitle}
                          </span>
                          {info.deviceName&&(
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 shrink-0 border border-slate-200 dark:border-slate-600">
                              {info.deviceName}
                            </span>
                          )}
                          <span className="text-[11px] text-slate-400 shrink-0">({f.size_formatted})</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[11px] text-slate-400 hidden sm:inline">{f.modified_at}</span>
                          <button
                            type="button"
                            disabled={generatingToday||loadingBackups}
                            onClick={() => downloadBackup(f)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/80 hover:bg-emerald-100 dark:hover:bg-emerald-900 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold transition-colors cursor-pointer"
                          >
                            <Download className="w-3 h-3" /> Tải về
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </details>

      <details id="technical-settings" className="group rounded-2xl border border-slate-300 bg-slate-50/80 p-4 sm:p-6">
        <summary className="cursor-pointer text-lg font-bold text-slate-900">
          <span className="ml-1 inline-flex items-center gap-2"><Cpu className="h-5 w-5 text-slate-600" /> Cấu hình kỹ thuật</span>
          <span className="mt-2 block text-sm font-normal leading-relaxed text-slate-500">Dành cho nhân viên kỹ thuật: calib 12 vòi, cảm biến, giới hạn bảo vệ và quản lý hệ thống. Bấm để mở.</span>
        </summary>
        <div className="mt-5 space-y-4">
          <fieldset disabled={!canConfigStm32} className="space-y-4 disabled:opacity-75">
            <details className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5" open>
              <summary className="cursor-pointer text-sm font-bold text-slate-800">
                Calib lưu lượng từng vòi
                <span className="mt-1 block text-xs font-normal leading-relaxed text-slate-500">Nhập lưu lượng L/h đã đo của từng vòi; mỗi vòi giữ một giá trị riêng.</span>
              </summary>
              <div className="mt-4 space-y-4">        {/* TÁCH RIÊNG RA THÀNH MỘT HÀNG RỘNG RÃI PHÍA DƯỚI */}
                <div className="mt-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      <h4 className="text-xs font-bold text-slate-800">Lưu lượng đo thực tế từng vòi (L/h)</h4>
                    </div>
                    <span className="text-[11px] text-slate-400">Áp lực khác nhau: đo và nhập riêng từng vòi A-1…C-4.</span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {[
                      { rowName: "Hàng A — Hẹn giờ",code: "A" },
                      { rowName: "Hàng B — Độ ẩm đất",code: "B" },
                      { rowName: "Hàng C — Đa cảm biến",code: "C" },
                    ].map(({ rowName,code }) => {
                      const potRates=config.potDripRateLph??DEFAULT_CONFIG.potDripRateLph;
                      const totalRow=[1,2,3,4].reduce((sum,p) => sum+(potRates[`${code}-${p}`]??2),0);
                      return (
                        <div key={code} className="p-3.5 rounded-xl bg-white border border-slate-200 shadow-2xs space-y-2">
                          <div className="flex items-center justify-between pb-1.5 border-b border-slate-100">
                            <span className="font-bold text-slate-800 text-xs">{rowName}</span>
                            <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 font-extrabold text-[11px] tabular-nums border border-emerald-200/60">
                              Tổng: {totalRow} L/h
                            </span>
                          </div>
                          <div className="grid grid-cols-4 gap-2">
                            {[1,2,3,4].map((p) => {
                              const potKey=`${code}-${p}`;
                              const val=potRates[potKey]??2;
                              return (
                                <label key={potKey} className="block text-center space-y-1">
                                  <span className="text-[10px] text-slate-500 font-bold block">{potKey}</span>
                                  <input
                                    type="number"
                                    step="0.1"
                                    min="0.1"
                                    max="20"
                                    value={val}
                                    onChange={(e) => {
                                      const num=Number(e.target.value);
                                      onChange((prev) => ({
                                        ...prev,
                                        potDripRateLph: {
                                          ...(prev.potDripRateLph??DEFAULT_CONFIG.potDripRateLph),
                                          [potKey]: num,
                                        },
                                      }));
                                    }}
                                    className="w-full px-1.5 py-1.5 text-xs text-center rounded-lg border border-slate-300 tabular-nums font-bold text-emerald-700 bg-slate-50 focus:bg-white focus:border-emerald-500 focus:outline-none"
                                    title={`Lưu lượng đầu nhỏ giọt chậu ${potKey} (Lít/giờ)`}
                                  />
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-slate-400 italic">
                    * Mẹo: Bạn có thể nhập nhanh ở bảng này hoặc bấm trực tiếp vào các nút <strong className="text-emerald-700">2L/h ✎</strong> trên sơ đồ giám sát.
                  </p>
                </div>
              </div>
            </details>
            <details className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <summary className="cursor-pointer text-sm font-bold text-slate-800">
                Giới hạn an toàn &amp; thời gian ngấm
                <span className="mt-1 block text-xs font-normal leading-relaxed text-slate-500">Thời gian mở van tối đa và khoảng nghỉ của từng hàng.</span>
              </summary>
              <div className="mt-4 space-y-4"><div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm"><div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3"><h4 className="font-bold text-slate-800">Hàng A</h4><label className="block">
                <span className="text-slate-600 font-semibold block mb-1">Giới hạn mở van tối đa (giây):</span>
                <input
                  type="number"
                  min={5}
                  value={config.maxSeconds[0]}
                  onChange={(e) => {
                    const val=Number(e.target.value);
                    onChange((p) => ({ ...p,maxSeconds: [val,p.maxSeconds[1],p.maxSeconds[2]] }));
                  }}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white tabular-nums"
                />
              </label></div><div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3"><h4 className="font-bold text-slate-800">Hàng B</h4><label className="block">
                <span className="text-slate-600 font-semibold block mb-1">Khoảng nghỉ giữa 2 lần tưới (giây):</span>
                <input
                  type="number"
                  value={config.soakSeconds[0]}
                  onChange={(e) => {
                    const val=Number(e.target.value);
                    onChange((p) => ({ ...p,soakSeconds: [val,p.soakSeconds[1]] }));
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
                        const val=Number(e.target.value);
                        onChange((p) => ({ ...p,maxSeconds: [p.maxSeconds[0],val,p.maxSeconds[2]] }));
                      }}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white tabular-nums"
                    />
                  </label></div><div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3"><h4 className="font-bold text-slate-800">Hàng C</h4><label className="block">
                    <span className="text-slate-600 font-semibold block mb-1">Nghỉ thấm (giây):</span>
                    <input
                      type="number"
                      value={config.soakSeconds[1]}
                      onChange={(e) => {
                        const val=Number(e.target.value);
                        onChange((p) => ({ ...p,soakSeconds: [p.soakSeconds[0],val] }));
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
                        const val=Number(e.target.value);
                        onChange((p) => ({ ...p,maxSeconds: [p.maxSeconds[0],p.maxSeconds[1],val] }));
                      }}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white tabular-nums"
                    />
                  </label></div></div></div>
            </details>
            <details id="climate-compensation-settings" className="scroll-mt-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <summary className="cursor-pointer text-sm font-bold text-slate-800">
                Bù tưới theo khí hậu — Hàng C
                <span className="mt-1 block text-xs font-normal leading-relaxed text-slate-500">Thông số VPD và mức tăng ngưỡng ẩm, lượng nước khi nóng khô.</span>
              </summary>
              <div className="mt-4 space-y-4"><div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm"><label className="block">
                <span className="text-slate-600 font-semibold block mb-1">Ngưỡng VPD nóng (kPa):</span>
                <input
                  type="number"
                  step="0.1"
                  value={config.vpdHot}
                  onChange={(e) => onChange((p) => ({ ...p,vpdHot: Number(e.target.value) }))}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white tabular-nums"
                />
              </label>
                <label className="block">
                  <span className="text-slate-600 font-semibold block mb-1">Bù ngưỡng ẩm (điểm %):</span>
                  <input
                    type="number"
                    value={config.vpdThresholdBoost}
                    onChange={(e) => onChange((p) => ({ ...p,vpdThresholdBoost: Number(e.target.value) }))}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="text-slate-600 font-semibold block mb-1">Hệ số tăng nước:</span>
                  <input
                    type="number"
                    step="0.05"
                    value={config.vpdVolumeBoost}
                    onChange={(e) => onChange((p) => ({ ...p,vpdVolumeBoost: Number(e.target.value) }))}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white tabular-nums"
                  />
                </label></div></div>
            </details>
            {/* HIỆU CHUẨN CẢM BIẾN ĐỘ ẨM ĐẤT (ADC 12-bit) */}
            <details className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-3">
              <summary className="text-xs font-bold text-slate-800 dark:text-slate-200 cursor-pointer select-none flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Droplets className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span className="text-sm">Hiệu Chuẩn Cảm Biến Độ Ẩm Đất (ADC 12-bit)</span>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                  ADC 0 – 4095
                </span>
              </summary>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Điều chỉnh giá trị ADC đo khi cảm biến khô trong không khí (Air ADC ~ 0% ẩm) và khi nhúng trong nước bão hòa (Water ADC ~ 100% ẩm). <em>Nhập số và bấm <strong>Enter</strong> hoặc nút <strong>Lưu mốc ADC</strong> để gửi xuống STM32.</em>
                </p>
                <button
                  type="button"
                  disabled={!canConfigStm32||busy}
                  onClick={onSave}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-all shadow-xs disabled:opacity-40 shrink-0 cursor-pointer"
                  title="Lưu các mốc ADC và gửi xuống STM32"
                >
                  <Save className="w-3.5 h-3.5" />
                  {busy? "Đang gửi...":"Lưu mốc ADC"}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs pt-1">
                {[
                  { label: "S1 • Hàng B (Chậu B-1)",channel: "PA0",idx: 0 },
                  { label: "S2 • Hàng B (Chậu B-3)",channel: "PA1",idx: 1 },
                  { label: "S3 • Hàng C (Chậu C-1)",channel: "PA2",idx: 2 },
                  { label: "S4 • Hàng C (Chậu C-3)",channel: "PA3",idx: 3 },
                ].map(({ label,channel,idx }) => {
                  const dryVal=(config.soilDry??DEFAULT_CONFIG.soilDry)[idx];
                  const wetVal=(config.soilWet??DEFAULT_CONFIG.soilWet)[idx];
                  const livePct=sample?.soil_pct?.[idx];
                  const delta=dryVal-wetVal;

                  return (
                    <div
                      key={idx}
                      className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-1 pb-1.5 border-b border-slate-100 dark:border-slate-800">
                        <div className="font-bold text-slate-800 dark:text-slate-200 text-xs truncate" title={label}>
                          {label}
                        </div>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-bold">
                          {channel}
                        </span>
                      </div>

                      {livePct!=null&&(
                        <div className="flex items-center justify-between text-[11px] bg-emerald-50/80 dark:bg-emerald-950/40 px-2 py-1 rounded-lg border border-emerald-200/60 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300">
                          <span className="font-medium">Đo thực tế:</span>
                          <strong className="font-bold tabular-nums">{livePct.toFixed(1)}%</strong>
                        </div>
                      )}

                      <label className="block space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-600 dark:text-slate-400 font-medium">Khô (Air ADC):</span>
                          <span className="text-[10px] text-slate-400">0% ẩm</span>
                        </div>
                        <input
                          type="number"
                          min={0}
                          max={4095}
                          value={dryVal}
                          onKeyDown={(e) => {
                            if(e.key==="Enter"&&canConfigStm32&&!busy) {
                              e.preventDefault();
                              onSave();
                            }
                          }}
                          onChange={(e) => {
                            const text=e.target.value;
                            const val=text===""? 0:Number(text);
                            if(!Number.isNaN(val)) {
                              onChange((prev) => {
                                const next=[...(prev.soilDry??DEFAULT_CONFIG.soilDry)] as [number,number,number,number];
                                next[idx]=val;
                                return { ...prev,soilDry: next };
                              });
                            }
                          }}
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:bg-white dark:focus:bg-slate-900 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100"
                          placeholder="3100"
                        />
                      </label>

                      <label className="block space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-600 dark:text-slate-400 font-medium">Ướt (Water ADC):</span>
                          <span className="text-[10px] text-slate-400">100% ẩm</span>
                        </div>
                        <input
                          type="number"
                          min={0}
                          max={4095}
                          value={wetVal}
                          onKeyDown={(e) => {
                            if(e.key==="Enter"&&canConfigStm32&&!busy) {
                              e.preventDefault();
                              onSave();
                            }
                          }}
                          onChange={(e) => {
                            const text=e.target.value;
                            const val=text===""? 0:Number(text);
                            if(!Number.isNaN(val)) {
                              onChange((prev) => {
                                const next=[...(prev.soilWet??DEFAULT_CONFIG.soilWet)] as [number,number,number,number];
                                next[idx]=val;
                                return { ...prev,soilWet: next };
                              });
                            }
                          }}
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:bg-white dark:focus:bg-slate-900 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100"
                          placeholder="1250"
                        />
                      </label>

                      <div className="pt-1 flex items-center justify-between text-[10px]">
                        <span className="text-slate-400">Độ nhạy Δ:</span>
                        <span className={`font-mono font-bold ${delta>=500? "text-emerald-600 dark:text-emerald-400":delta>0? "text-amber-600 dark:text-amber-400":"text-rose-600 dark:text-rose-400"}`}>
                          {delta} ADC {delta<=0&&"(Lỗi: Khô ≤ Ướt)"}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/80 dark:border-slate-800">
                <div className="p-2.5 rounded-lg bg-sky-50 dark:bg-sky-950/40 border border-sky-100 dark:border-sky-900 text-[11px] text-sky-900 dark:text-sky-200 leading-relaxed flex-1 min-w-[260px]">
                  💡 <strong>Hướng dẫn hiệu chuẩn:</strong> Lau khô que cảm biến trong không khí để đo mốc <strong>Khô (Air ADC ~ 3100)</strong>; nhúng ngập phần điện dung vào nước sạch để đo mốc <strong>Ướt (Water ADC ~ 1250)</strong>. STM32 tính: <code>Độ ẩm (%) = (Air − Đo) / (Air − Water) × 100%</code>.
                </div>
                <button
                  type="button"
                  disabled={!canConfigStm32||busy}
                  onClick={onSave}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-all shadow-xs disabled:opacity-40 shrink-0 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  {busy? "Đang gửi...":"Lưu mốc ADC xuống STM32"}
                </button>
              </div>
            </details>

            <details className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <summary className="cursor-pointer text-sm font-bold text-slate-800">
                Phao bồn nước &amp; bảo vệ dòng chảy
                <span className="mt-1 block text-xs font-normal leading-relaxed text-slate-500">Cực tính phao và độ trễ kiểm tra dòng chảy theo phần cứng.</span>
              </summary>
              <div className="mt-4 space-y-4">        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
                  <div className="font-bold text-slate-700">Phao báo mức bồn nước</div>
                  <label className="block">
                    <span className="text-[11px] text-slate-500">Mức logic khi bồn cạn:</span>
                    <select
                      value={config.floatLowLevel? "low":"high"}
                      onChange={(e) => onChange((p) => ({ ...p,floatLowLevel: e.target.value==="low" }))}
                      className="w-full mt-0.5 px-2 py-1.5 rounded-lg border border-slate-300 bg-white"
                    >
                      <option value="low">Mức LOW (đóng GND)</option>
                      <option value="high">Mức HIGH (hở mạch)</option>
                    </select>
                  </label>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
                  <div className="font-bold text-slate-700">Bảo vệ dòng chảy</div>
                  <label className="block">
                    <span className="text-[11px] text-slate-500">Trễ kiểm tra mất dòng (giây):</span>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={config.noFlowDelaySec??DEFAULT_CONFIG.noFlowDelaySec}
                      onChange={(e) => onChange((p) => ({ ...p,noFlowDelaySec: Number(e.target.value) }))}
                      className="w-full mt-0.5 px-2 py-1.5 rounded-lg border border-slate-300 tabular-nums"
                    />
                  </label>
                </div>
              </div>

              </div>
            </details>
          </fieldset>
          <details className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <summary className="cursor-pointer text-sm font-bold text-slate-800">
              Đồng hồ thiết bị &amp; thông số mặc định
              <span className="mt-1 block text-xs font-normal leading-relaxed text-slate-500">Đồng bộ giờ DS3231 hoặc khôi phục bộ thông số khi bảo trì.</span>
            </summary>
            <div className="mt-4 space-y-4"><div className="flex flex-wrap items-center gap-3">          {rtcTime&&(
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold tabular-nums">
                <Clock className="w-3.5 h-3.5 text-slate-500" /> RTC: {rtcTime}
              </span>
            )}
              {onSyncRtc&&(
                <button
                  type="button"
                  disabled={!canControl||busy}
                  onClick={onSyncRtc}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold disabled:opacity-40"
                  title="Gửi giờ hiện tại xuống module đồng hồ DS3231 trên STM32"
                >
                  <Clock className="w-3.5 h-3.5" /> Đồng bộ giờ DS3231
                </button>
              )}

              <button type="button" disabled={!canConfigStm32||busy}
                onClick={() => onChange(DEFAULT_CONFIG)}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-40">
                <RotateCcw className="h-4 w-4" /> Khôi phục thông số mặc định
              </button>
            </div></div>
          </details>
          {/* THANH THAO TÁC LƯU DƯỚI ĐÁY */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Bấm <strong>"Lưu &amp; Gửi thông số"</strong> để lưu trên máy chủ và gửi xuống thiết bị. Cần đối chiếu xác nhận áp dụng từ STM32.
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!canConfigStm32||busy||!!rowAScheduleError}
                onClick={() => onChange(DEFAULT_CONFIG)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold disabled:opacity-40 cursor-pointer shadow-2xs"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Mặc định
              </button>
              <button
                type="button"
                disabled={!canConfigStm32||busy||!!rowAScheduleError}
                onClick={onSave}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold disabled:opacity-40 shadow-xs cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {busy? "Đang lưu...":"Lưu & Gửi thông số"}
              </button>
            </div>
          </div>
          <details className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <summary className="cursor-pointer text-sm font-bold text-slate-800">
              Quản lý thiết bị
              <span className="mt-1 block text-xs font-normal leading-relaxed text-slate-500">Đổi tên, chọn trạm hoặc quản lý danh sách thiết bị.</span>
            </summary>
            <div className="mt-4 space-y-4">      {/* Quản lý & Đổi tên thiết bị */}
              <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-xl bg-emerald-50 border border-emerald-200/80 text-emerald-700 shrink-0">
                      <Cpu className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">Quản lý &amp; Đổi tên thiết bị</h2>
                      <p className="text-xs text-slate-500">Đổi tên hiển thị cho các trạm điều khiển trong danh sách. Mã MQTT và dữ liệu cũ không thay đổi.</p>
                    </div>
                  </div>
                  {deviceId&&(
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                      <span className="text-slate-500">Đang chọn:</span>
                      <strong className="font-semibold text-slate-800">{deviceName||deviceId}</strong>
                      <span className={`inline-block w-2 h-2 rounded-full ${deviceStatus==="online"? "bg-emerald-500":"bg-slate-400"}`} />
                    </div>
                  )}
                </div>

                {/* Ô đổi tên thiết bị đang làm việc */}
                <div className="bg-slate-50/80 rounded-xl p-3.5 border border-slate-200/80 space-y-2">
                  <div className="text-xs font-bold text-slate-700 flex items-center justify-between">
                    <span>Đổi tên thiết bị đang giám sát: <span className="font-mono text-emerald-700">[{deviceId}]</span></span>
                    {deviceStatus&&(
                      <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${deviceStatus==="online"? "bg-emerald-100 text-emerald-800":"bg-slate-200 text-slate-600"}`}>
                        {deviceStatus==="online"? "● Online":"○ Offline"}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      id="device-display-name"
                      type="text"
                      maxLength={255}
                      value={editedDeviceName}
                      onChange={(event) => setEditedDeviceName(event.target.value)}
                      disabled={!canEditDevice||savingDeviceName}
                      placeholder="Nhập tên mới cho thiết bị..."
                      className="flex-1 min-w-[220px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:bg-slate-100"
                    />
                    {canEditDevice? (
                      <button
                        type="button"
                        onClick={saveDeviceName}
                        disabled={savingDeviceName||!editedDeviceName.trim()||editedDeviceName.trim()===deviceName}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors disabled:opacity-40"
                      >
                        <Save className="w-3.5 h-3.5" />
                        {savingDeviceName? "Đang lưu...":"Lưu tên thiết bị"}
                      </button>
                    ):(
                      <span className="text-xs text-slate-500 italic">Đăng nhập tài khoản để đổi tên</span>
                    )}
                  </div>
                </div>

                {/* Danh sách toàn bộ thiết bị trong hệ thống */}
                {devices&&devices.length>0&&(
                  <div className="space-y-2 pt-1">
                    <h3 className="text-xs font-bold text-slate-700">Tất cả thiết bị trong hệ thống ({devices.length}):</h3>
                    <div className="divide-y divide-slate-100 border border-slate-200/90 rounded-xl overflow-hidden bg-white">
                      {devices.map((dev) => {
                        const isCurrent=dev.id===deviceId;
                        const isEditingThis=editingDeviceId===dev.id;

                        return (
                          <div key={dev.id} className={`p-3 flex flex-wrap items-center justify-between gap-3 text-xs transition-colors ${isCurrent? "bg-emerald-50/40":"hover:bg-slate-50"}`}>
                            <div className="flex items-center gap-2.5 min-w-[240px]">
                              <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${dev.status==="online"? "bg-emerald-500 shadow-xs shadow-emerald-400":"bg-slate-300"}`} />
                              <div>
                                {isEditingThis? (
                                  <div className="flex items-center gap-1.5 mt-0.5">
                                    <input
                                      type="text"
                                      value={editingDeviceNameDraft}
                                      onChange={(e) => setEditingDeviceNameDraft(e.target.value)}
                                      disabled={savingDeviceId===dev.id}
                                      className="px-2.5 py-1 rounded-lg border border-emerald-400 text-xs font-bold text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                                      placeholder="Nhập tên mới..."
                                      autoFocus
                                    />
                                    <button
                                      type="button"
                                      onClick={() => handleSaveItemName(dev.id)}
                                      disabled={savingDeviceId===dev.id||!editingDeviceNameDraft.trim()}
                                      className="p-1 rounded-md bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                                      title="Lưu"
                                    >
                                      <Check className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingDeviceId(null)}
                                      disabled={savingDeviceId===dev.id}
                                      className="p-1 rounded-md bg-slate-200 text-slate-700 hover:bg-slate-300"
                                      title="Hủy"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ):(
                                  <div className="flex items-center gap-2">
                                    <span className="font-bold text-slate-800 text-xs">{dev.name||dev.id}</span>
                                    {isCurrent&&(
                                      <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                        Đang chọn
                                      </span>
                                    )}
                                  </div>
                                )}
                                <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                                  Mã ID: {dev.id} • {dev.status==="online"? "Trực tuyến":"Ngoại tuyến"}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {canEditDevice&&!isEditingThis&&(
                                <button
                                  type="button"
                                  onClick={() => startEditDevice(dev)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold text-[11px] transition-colors"
                                >
                                  <Edit2 className="w-3 h-3 text-slate-500" />
                                  Đổi tên
                                </button>
                              )}
                              {!isCurrent&&onSelectDevice&&(
                                <button
                                  type="button"
                                  onClick={() => onSelectDevice(dev.id)}
                                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-50 hover:text-emerald-800 text-slate-700 font-semibold text-[11px] transition-colors"
                                >
                                  Chọn làm việc
                                </button>
                              )}
                              {canEditDevice&&!isCurrent&&onDeleteDevice&&(
                                <button
                                  type="button"
                                  onClick={() => handleDeleteItem(dev)}
                                  disabled={deletingDeviceId===dev.id}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 font-semibold text-[11px] transition-colors disabled:opacity-40"
                                  title="Xóa thiết bị"
                                >
                                  <Trash2 className="w-3 h-3 text-rose-500" />
                                  {deletingDeviceId===dev.id? "Đang xóa...":"Xóa"}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </details>
          {/* Thông tin hạ tầng & Kết nối kỹ thuật */}
          {isLive&&(
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <Server className="w-4 h-4 text-emerald-700" />
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">Thông số kỹ thuật hạ tầng &amp; Đường truyền</h3>
                </div>
                <span className="text-[11px] font-medium text-slate-500">Mã thiết bị: <strong className="font-mono text-slate-700">{deviceId||"stm32_01"}</strong></span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/60 space-y-1">
                  <div className="text-[11px] text-slate-500 font-medium">Trình duyệt ↔ Backend (WebSocket)</div>
                  <div className="font-bold flex items-center gap-1.5">
                    <span className={`w-2 h-2 rounded-full ${wsConnected? "bg-emerald-500":"bg-slate-400"}`} />
                    <span className={wsConnected? "text-emerald-700":"text-slate-600"}>{wsConnected? "Đã nối Backend":"Chưa nối Backend"}</span>
                  </div>
                  <div className="text-[10px] text-slate-500">Thiết bị: {deviceStatus==="online"? "đang kết nối":deviceStatus==="offline"? "mất kết nối":"đang chờ trạng thái"}</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/60 space-y-1">
                  <div className="text-[11px] text-slate-500 font-medium">Cường độ sóng 4G LTE</div>
                  <div className="font-bold text-slate-800 flex items-center gap-1.5">
                    <Wifi className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{rssiDbm!=null? `${rssiDbm} dBm`:"Chưa có dữ liệu"}</span>
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/60 space-y-1">
                  <div className="text-[11px] text-slate-500 font-medium">Gói tin gần nhất</div>
                  <div className="font-bold text-slate-800 tabular-nums">
                    {lastSeenText||"Chưa nhận dữ liệu"}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/60 space-y-1">
                  <div className="text-[11px] text-slate-500 font-medium">Máy chủ MQTT Broker</div>
                  <div className="font-bold text-slate-800 truncate" title="EMQX Cloud TLS Port 8883">
                    EMQX Cloud (TLS 8883)
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/60 space-y-1">
                  <div className="text-[11px] text-slate-500 font-medium">Thư mục Google Drive</div>
                  <div className="font-bold text-slate-800 flex items-center gap-1.5">
                    <FolderOpen className="w-3.5 h-3.5 text-emerald-600" />
                    <a
                      href="https://drive.google.com/drive/folders/16SKU77l-dcnhawxh-SAJGT0E8i2um0QZ?usp=sharing"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-700 hover:underline inline-flex items-center gap-1"
                      title="Mở thư mục Google Drive chứa file sao lưu"
                    >
                      Mở Drive <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                  <div className="text-[10px] text-slate-500 truncate" title="Thư mục sao lưu dữ liệu tự động">
                    Chứa file sao lưu CSV
                  </div>
                </div>
              </div>
            </div>
          )}

          <details className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <summary className="cursor-pointer text-sm font-bold text-slate-800">
              Tài khoản &amp; phân quyền
              <span className="mt-1 block text-xs font-normal leading-relaxed text-slate-500">Quản trị viên quản lý tài khoản và quyền truy cập.</span>
            </summary>
            <div className="mt-4 space-y-4">      <UserManagementPanel
              enabled={effectiveRole==="admin"}
              isLive={isLive}
              currentUsername={currentUsername}
              onFetchUsers={onFetchUsers}
              onCreateUser={onCreateUser}
              onUpdateUser={onUpdateUser}
              onDeleteUser={onDeleteUser}
              onNotify={onNotify}
            />

            </div>
          </details>

        </div>
      </details>
    </div>
  );
}
