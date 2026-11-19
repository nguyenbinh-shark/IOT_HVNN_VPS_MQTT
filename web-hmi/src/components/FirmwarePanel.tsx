import { useEffect, useState } from "react";
import { Cpu, RefreshCw, RotateCcw, Upload } from "lucide-react";
import type { BackendApi, FirmwareImage, FirmwareStatus, FirmwareResetTarget } from "../services/api";

type Props = { api?: BackendApi; isLive: boolean; isAdmin: boolean; deviceId?: string };
const operationLabels: Record<string, string> = {
  queued: "Đang chờ ESP32", running: "Đang cập nhật", succeeded: "ESP32 báo nạp thành công",
  failed: "Cập nhật thất bại", unknown: "Chưa xác nhận kết quả", unconfirmed: "Lần nạp trước chưa được xác nhận",
};
const phaseLabels: Record<string, string> = {
  download: "ESP32 đang tải firmware", flash: "Đã tải tệp, chuẩn bị ghi STM32",
  erase: "Đang xóa vùng nhớ STM32", program: "Đang ghi firmware STM32", verify: "Đang đọc lại để kiểm tra",
  finalize: "Đã kiểm tra dữ liệu 100%, chờ ESP32 báo kết quả cuối cùng",
};
const resetLabels: Record<FirmwareResetTarget, string> = { esp32: "ESP32", stm32: "STM32", ec600n: "EC600N" };
const resetTargets: FirmwareResetTarget[] = ["esp32", "stm32", "ec600n"];

export default function FirmwarePanel({ api, isLive, isAdmin, deviceId }: Props) {
  const [status, setStatus] = useState<FirmwareStatus | null>(null);
  const [image, setImage] = useState<FirmwareImage | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [resetConfirm, setResetConfirm] = useState<FirmwareResetTarget | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [statusError, setStatusError] = useState("");
  const [notice, setNotice] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const enabled = isLive && isAdmin && !!api;

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    setStatus(null);
    if (enabled && api) {
      const poll = async () => {
        try {
          const next = await api.getFirmwareStatus();
          if (!stopped) { setStatus(next); setStatusError(""); }
        } catch (e) {
          if (!stopped) { setStatus(null); setStatusError(e instanceof Error ? e.message : String(e)); }
        }
        if (!stopped) timer = setTimeout(poll, 2000);
      };
      void poll();
    }
    return () => { stopped = true; clearTimeout(timer); };
  }, [api, enabled]);

  const mapped = !!status?.configured && status.device_id === deviceId;
  const active = ["queued", "running", "unknown"].includes(status?.operation?.state ?? "");
  const running = ["queued", "running"].includes(status?.operation?.state ?? "");
  const espBusy = status?.programmer?.busy && status.programmer.mqtt_state === "online";
  const available = enabled && mapped && status?.mqtt_connected && !busy;
  const canReset = enabled && mapped;

  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => { if (!mapped) setResetConfirm(null); }, [mapped]);

  async function act(action: "upload" | "check" | "flash" | "reset") {
    if (!api || !deviceId) return;
    setBusy(action); setError(""); setNotice("");
    try {
      if (action === "upload" && file) {
        setImage(null);
        const result = await api.uploadFirmware(file);
        setImage(result); setConfirmed(false);
        setNotice("Đã tải tệp lên máy chủ. Chưa gửi lệnh nạp STM32.");
      } else if (action === "reset" && resetConfirm) {
        const reset = await api.resetFirmwareDevice(deviceId, resetConfirm);
        setResetConfirm(null); setConfirmed(false);
        setStatus((prev) => prev ? { ...prev, probe_ready: false, stm32_link: "unknown", reset } : prev);
        setNotice(`Đã gửi lệnh reset ${resetLabels[resetConfirm]}; đang chờ phản hồi. Web không tự gửi lại lệnh nạp STM32.`);
      } else if (action === "check") {
        await api.checkFirmwareTarget(deviceId);
        setStatus((prev) => prev ? { ...prev, probe_ready: false } : prev);
        setNotice("Đã gửi yêu cầu kiểm tra. Đang chờ ESP32 phản hồi loại chip STM32.");
      } else if (action === "flash" && image && confirmed) {
        const operation = await api.flashFirmware(deviceId, image.id);
        setConfirmed(false);
        setNotice("Đã gửi lệnh nạp. Theo dõi tiến trình và kết quả do ESP32 báo về bên dưới.");
        // Lock immediately while waiting for the next poll.
        setStatus((prev) => prev ? { ...prev, probe_ready: false, operation } : prev);
      }
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(""); }
  }

  const button = "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold disabled:opacity-40 disabled:cursor-not-allowed";
  const detail = status?.operation?.detail ?? "";
  const progress = /flash: (erase|program|verify) (\d+)%/.exec(detail);
  const stage = progress ? ({ erase: "Xóa vùng nhớ", program: "Ghi firmware", verify: "Đọc lại để kiểm tra" }[progress[1]]) : "";
  const elapsed = status?.operation?.started_at ? Math.max(0, Math.floor(now / 1000 - status.operation.started_at)) : null;
  const operationLabel = running && status?.operation?.phase
    ? phaseLabels[status.operation.phase] ?? operationLabels[status.operation.state]
    : operationLabels[status?.operation?.state ?? ""];
  const programmer = status?.programmer;
  const espState = programmer?.mqtt_state ?? "unknown";
  const espLabel = { online: "Đang có tín hiệu MQTT", offline: "Mất tín hiệu MQTT", recent: "Có phản hồi gần đây", unknown: "Chưa xác định kết nối" }[espState];
  const espTone = espState === "online" || espState === "recent" ? "text-emerald-700 dark:text-emerald-300" : espState === "offline" ? "text-red-700 dark:text-red-300" : "text-slate-500";
  const responseAge = status?.last_seen ? Math.max(0, Math.floor(now / 1000 - status.last_seen)) : null;
  const ageLabel = responseAge === null ? "Chưa nhận phản hồi" : responseAge < 60 ? `${responseAge} giây trước` : responseAge < 3600 ? `${Math.floor(responseAge / 60)} phút trước` : `${Math.floor(responseAge / 3600)} giờ trước`;

  return <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-700 dark:bg-slate-900">
    <div className="flex items-start gap-3">
      <Cpu className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-400" />
      <div><h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">Cập nhật firmware STM32 qua ESP32</h2>
        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">Tải tệp .bin lên máy chủ → ESP32 nhận lệnh, tải tệp và nạp STM32 qua cổng SWD.</p>
      </div>
    </div>
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
      Bộ nạp hiện hỗ trợ <strong>STM32F401xB/C, tối đa 256 KiB, địa chỉ 0x08000000</strong>. Chỉ dùng tệp build đúng bo mạch; không dùng firmware F407. Dừng tưới và kiểm tra bơm, van đã tắt trước khi nạp. Giữ nguồn STM32, ESP32 và Wi-Fi ổn định đến khi có kết quả.
    </div>
    {!enabled ? <p className="text-xs text-slate-500">Chuyển sang Live và đăng nhập tài khoản Admin để cập nhật firmware. Chế độ Demo không gửi lệnh nạp.</p> : <>
      <div className="grid gap-2 text-xs sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800"><span className="text-slate-500">Trạm gắn bộ nạp</span><p className="mt-1 break-all font-semibold">{status?.device_id || "Chưa cấu hình"}</p></div>
        <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800"><span className="text-slate-500">Máy chủ ↔ MQTT</span><p className="mt-1 font-semibold">{status ? status.mqtt_connected ? "Đã kết nối" : "Mất kết nối" : "Chưa có dữ liệu"}</p></div>
        <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800"><span className="text-slate-500">ESP32 ↔ MQTT</span><p className={`mt-1 font-semibold ${espTone}`}>{espLabel}</p><p className="mt-1 text-[11px] text-slate-500">Phản hồi: {ageLabel}</p></div>
        <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800"><span className="text-slate-500">ESP32 ↔ STM32</span><p className="mt-1 font-semibold">{status?.probe_ready ? "Đã kiểm tra F401, có thể nạp" : status?.stm32_link === "disconnected" ? "Không thấy STM32" : "Cần kiểm tra lại"}</p></div>
      </div>
      <div className="grid gap-x-4 gap-y-1 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-700 sm:grid-cols-2">
        <p className="break-all"><span className="text-slate-500">ESP32 ID: </span>{programmer?.device_id || "Chưa nhận"}</p>
        <p><span className="text-slate-500">IP Wi-Fi: </span>{programmer?.ip || "Chưa nhận"}</p>
        <p className="break-all"><span className="text-slate-500">Firmware ESP32: </span>{programmer?.firmware || "Chưa báo phiên bản"}</p>
        <p><span className="text-slate-500">Tín hiệu Wi-Fi: </span>{programmer?.rssi !== undefined ? `${programmer.rssi} dBm` : "Chưa nhận"}{programmer?.uptime_s !== undefined ? ` · Đã chạy ${Math.floor(programmer.uptime_s / 60)} phút` : ""}</p>
        {espState === "online" && programmer?.busy !== undefined && <p><span className="text-slate-500">Tác vụ ESP32: </span>{espBusy ? "Đang xử lý tác vụ" : "Đang rảnh"}</p>}
      </div>
      {status && !status.mqtt_connected && <p className="text-xs text-amber-700 dark:text-amber-300">Máy chủ đang mất MQTT; chưa thể cập nhật trạng thái ESP32 hoặc gửi lệnh.</p>}
      {status && !programmer?.heartbeat_supported && <p className="text-xs text-slate-500">ESP32 chưa báo heartbeat định kỳ. Phản hồi gần nhất chưa đủ xác nhận thiết bị còn online; bản firmware có heartbeat sẽ cập nhật trạng thái mỗi 30 giây.</p>}
      {status && !mapped && <p className="text-xs text-amber-700 dark:text-amber-300">{status.configured ? `Chọn trạm ${status.device_id} để dùng bộ nạp này.` : "Máy chủ chưa gán bộ nạp cho trạm. Cần cấu hình OTA_DEVICE_ID và URL tải firmware trước khi sử dụng."}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={`${button} border border-slate-300 text-slate-700 dark:border-slate-600 dark:text-slate-200`} disabled={!available || running} onClick={() => void act("check")}><RefreshCw className="h-4 w-4" />{busy === "check" ? "Đang gửi…" : "1. Kiểm tra STM32"}</button>
        {resetTargets.map((target) => <button key={target} type="button" className={`${button} border border-amber-300 text-amber-800 dark:border-amber-700 dark:text-amber-200`} disabled={!canReset} onClick={() => setResetConfirm(target)}><RotateCcw className="h-4 w-4" />Reset {resetLabels[target]}</button>)}
      </div>
      <p className="text-xs text-slate-500">Mỗi lần xác nhận chỉ gửi một lệnh reset. Không tự gửi lại, không khóa thời gian chờ phản hồi.</p>
      {resetConfirm && <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
        <p>Khởi động lại {resetLabels[resetConfirm]} tại trạm <strong>{deviceId}</strong>?</p>
        <p>{resetConfirm === "esp32" ? "Kết nối MQTT của ESP32 sẽ gián đoạn tạm thời. Sau đó cần kiểm tra lại STM32." : resetConfirm === "stm32" ? "STM32 khởi động lại có thể ngắt quá trình tưới. Kiểm tra bơm, van và telemetry mới sau reset." : "ESP32 phát xung qua STM32 để yêu cầu reset EC600N. Kết nối 4G của trạm có thể gián đoạn tạm thời."}</p>
        {status?.operation?.state === "unknown" && <p>Kết quả lần nạp trước chưa rõ. Chỉ reset khi đã kiểm tra thiết bị; reset không xác nhận lần nạp đó thành công.</p>}
        <div className="flex flex-wrap gap-2"><button type="button" className={`${button} bg-amber-700 text-white`} disabled={!canReset} onClick={() => void act("reset")}>Xác nhận reset {resetLabels[resetConfirm]}</button><button type="button" className={`${button} border border-amber-300`} onClick={() => setResetConfirm(null)}>Hủy</button></div>
      </div>}
      {status?.reset && <p role="status" className={`text-xs ${["unknown", "refused", "failed"].includes(status.reset.state) ? "text-amber-700 dark:text-amber-300" : "text-slate-600 dark:text-slate-300"}`}>{status.reset.detail}</p>}
      <p className="break-words text-xs text-slate-500">{status?.detail}</p>
      <div className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
        <label className="block text-xs font-bold" htmlFor="stm32-firmware-file">2. Chọn firmware .bin</label>
        <input id="stm32-firmware-file" type="file" accept=".bin,application/octet-stream" disabled={!!busy || active} className="block w-full text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:px-3 file:py-2 file:font-semibold file:text-emerald-800" onChange={(e) => {
          const next = e.target.files?.[0] ?? null;
          setFile(next); setImage(null); setConfirmed(false); setError(""); setNotice("");
          if (next && (!next.name.toLowerCase().endsWith(".bin") || next.size < 8 || next.size > 256 * 1024)) setError("Chọn tệp .bin từ 8 byte đến 256 KiB.");
        }} />
        <button type="button" className={`${button} bg-slate-800 text-white dark:bg-slate-700`} disabled={!mapped || !file || !!busy || active || file.size < 8 || file.size > 256 * 1024 || !file.name.toLowerCase().endsWith(".bin")} onClick={() => void act("upload")}><Upload className="h-4 w-4" />{busy === "upload" ? "Đang tải tệp…" : "Tải tệp lên máy chủ"}</button>
        {image && <div className="space-y-1 text-xs"><p><strong>{image.filename}</strong> · {image.size.toLocaleString("vi-VN")} byte</p><p className="break-all font-mono text-[11px] text-slate-500">SHA-256: {image.sha256}</p><p className="text-slate-500">Tệp đã qua kiểm tra kích thước và vector khởi động; cần xác nhận bản build đúng bo mạch.</p></div>}
      </div>
      <label className="flex items-start gap-2 text-xs leading-relaxed"><input type="checkbox" className="mt-0.5" checked={confirmed} disabled={!image || active || !!busy} onChange={(e) => setConfirmed(e.target.checked)} /><span>Tôi đã chọn đúng firmware cho STM32F401 tại trạm <strong>{deviceId}</strong>, đã dừng tưới, kiểm tra bơm và van đã tắt, và bảo đảm nguồn ổn định.</span></label>
      <button type="button" className={`${button} bg-emerald-700 text-white hover:bg-emerald-800`} disabled={!available || !status?.probe_ready || !image || !confirmed || active} onClick={() => void act("flash")}><Cpu className="h-4 w-4" />{busy === "flash" ? "Đang gửi lệnh…" : "3. Cập nhật STM32"}</button>
      {notice && <p role="status" className="text-xs text-emerald-700 dark:text-emerald-300">{notice}</p>}
      {(error || statusError) && <p role="alert" className="text-xs text-red-700 dark:text-red-300">{error || `Không đọc được trạng thái: ${statusError}`}</p>}
      {status?.operation && <div aria-live="polite" className={`space-y-2 rounded-xl p-3 text-xs ${status.operation.state === "unknown" ? "border border-amber-300 bg-amber-50 dark:border-amber-700 dark:bg-amber-950/40" : "bg-slate-50 dark:bg-slate-800"}`}>
        <p className="font-bold">{operationLabel ?? status.operation.state}</p><p className="break-words">{detail}</p>
        {status.operation.filename && <p>Tệp: <strong>{status.operation.filename}</strong></p>}
        {running && elapsed !== null && <p aria-live="off">Đã chờ {Math.floor(elapsed / 60)} phút {elapsed % 60} giây.</p>}
        {running && status.operation.phase === "download" && <p>Nếu không nhận được kết quả tải trong 120 giây, web sẽ báo chưa xác nhận kết quả. Không tự gửi lại lệnh nạp.</p>}
        {running && status.operation.phase === "finalize" && <p>Đang chờ ESP32 xác nhận STM32 chạy lại. Nếu chưa có kết quả sau 120 giây, web sẽ báo chưa xác nhận kết quả.</p>}
        {progress && <><p>{stage}: {progress[2]}%</p><progress className="h-2 w-full accent-emerald-600" max={100} value={Number(progress[2])} aria-label={stage} /></>}
        {status.operation.state === "succeeded" && <p>ESP32 báo đã ghi và kiểm tra dữ liệu. Hãy đối chiếu telemetry mới, cấu hình và trạng thái bơm/van sau khi STM32 khởi động lại.</p>}
        {status.operation.state === "unknown" && <p>Không tự gửi lại lệnh. Bấm Kiểm tra STM32 để xác định bộ nạp đã rảnh trước khi thử lại.</p>}
      </div>}
      <details className="text-xs"><summary className="cursor-pointer font-semibold text-slate-600 dark:text-slate-300">Nhật ký phản hồi ESP32</summary><div className="mt-2 max-h-56 space-y-1 overflow-auto rounded-xl bg-slate-950 p-3 font-mono text-[11px] text-slate-200">{status?.logs.length ? status.logs.map((entry, i) => <p className="break-words" key={`${entry.time}-${i}`}>{new Date(entry.time * 1000).toLocaleTimeString("vi-VN")} {entry.message}</p>) : "Chưa có phản hồi."}</div></details>
    </>}
  </section>;
}
