import { useEffect, useState } from "react";
import { Cpu, RefreshCw, Upload } from "lucide-react";
import type { BackendApi, FirmwareImage, FirmwareStatus } from "../services/api";

type Props = { api?: BackendApi; isLive: boolean; isAdmin: boolean; deviceId?: string };
const operationLabels: Record<string, string> = {
  queued: "Đang chờ ESP32", running: "Đang cập nhật", succeeded: "ESP32 báo nạp thành công",
  failed: "Cập nhật thất bại", unknown: "Chưa xác nhận kết quả", unconfirmed: "Lần nạp trước chưa được xác nhận",
};

export default function FirmwarePanel({ api, isLive, isAdmin, deviceId }: Props) {
  const [status, setStatus] = useState<FirmwareStatus | null>(null);
  const [image, setImage] = useState<FirmwareImage | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [statusError, setStatusError] = useState("");
  const [notice, setNotice] = useState("");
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
  const available = enabled && mapped && status?.mqtt_connected && !busy;

  async function act(action: "upload" | "check" | "flash") {
    if (!api || !deviceId) return;
    setBusy(action); setError(""); setNotice("");
    try {
      if (action === "upload" && file) {
        setImage(null);
        const result = await api.uploadFirmware(file);
        setImage(result); setConfirmed(false);
        setNotice("Đã tải tệp lên máy chủ. Chưa gửi lệnh nạp STM32.");
      } else if (action === "check") {
        await api.checkFirmwareTarget(deviceId);
        setStatus((prev) => prev ? { ...prev, probe_ready: false } : prev);
        setNotice("Đã gửi yêu cầu kiểm tra. Đang chờ ESP32 phản hồi loại chip STM32.");
      } else if (action === "flash" && image && confirmed) {
        await api.flashFirmware(deviceId, image.id);
        setConfirmed(false);
        setNotice("Đã gửi lệnh nạp. Theo dõi tiến trình và kết quả do ESP32 báo về bên dưới.");
        // Lock immediately while waiting for the next poll.
        setStatus((prev) => prev ? { ...prev, probe_ready: false, operation: { state: "queued", detail: "Chờ ESP32 nhận lệnh" } } : prev);
      }
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(""); }
  }

  const button = "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold disabled:opacity-40 disabled:cursor-not-allowed";
  const detail = status?.operation?.detail ?? "";
  const progress = /flash: (erase|program|verify) (\d+)%/.exec(detail);
  const stage = progress ? ({ erase: "Xóa vùng nhớ", program: "Ghi firmware", verify: "Đọc lại để kiểm tra" }[progress[1]]) : "";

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
      <div className="grid gap-2 text-xs sm:grid-cols-3">
        <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800"><span className="text-slate-500">Trạm gắn bộ nạp</span><p className="mt-1 break-all font-semibold">{status?.device_id || "Chưa cấu hình"}</p></div>
        <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800"><span className="text-slate-500">Máy chủ ↔ MQTT</span><p className="mt-1 font-semibold">{status ? status.mqtt_connected ? "Đã kết nối" : "Mất kết nối" : "Chưa có dữ liệu"}</p></div>
        <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800"><span className="text-slate-500">ESP32 ↔ STM32</span><p className="mt-1 font-semibold">{status?.probe_ready ? "Đã kiểm tra F401, có thể nạp" : status?.stm32_link === "disconnected" ? "Không thấy STM32" : "Cần kiểm tra lại"}</p></div>
      </div>
      {status && !mapped && <p className="text-xs text-amber-700 dark:text-amber-300">{status.configured ? `Chọn trạm ${status.device_id} để dùng bộ nạp này.` : "Máy chủ chưa gán bộ nạp cho trạm. Cần cấu hình OTA_DEVICE_ID và URL tải firmware trước khi sử dụng."}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={`${button} border border-slate-300 text-slate-700 dark:border-slate-600 dark:text-slate-200`} disabled={!available || running} onClick={() => void act("check")}><RefreshCw className="h-4 w-4" />{busy === "check" ? "Đang gửi…" : "1. Kiểm tra STM32"}</button>
        <span className="text-xs text-slate-500">Kiểm tra có hiệu lực 60 giây. {status?.last_seen ? `Phản hồi ESP32 gần nhất: ${new Date(status.last_seen * 1000).toLocaleTimeString("vi-VN")}.` : "Chưa nhận phản hồi ESP32."}</span>
      </div>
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
      {status?.operation && <div aria-live="polite" className="space-y-2 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800">
        <p className="font-bold">{operationLabels[status.operation.state] ?? status.operation.state}</p><p className="break-words">{detail}</p>
        {progress && <><p>{stage}: {progress[2]}%</p><progress className="h-2 w-full accent-emerald-600" max={100} value={Number(progress[2])} aria-label={stage} /></>}
        {status.operation.state === "succeeded" && <p>ESP32 báo đã ghi và kiểm tra dữ liệu. Hãy đối chiếu telemetry mới, cấu hình và trạng thái bơm/van sau khi STM32 khởi động lại.</p>}
        {status.operation.state === "unknown" && <p>Không tự gửi lại lệnh. Bấm Kiểm tra STM32 để xác định bộ nạp đã rảnh trước khi thử lại.</p>}
      </div>}
      <details className="text-xs"><summary className="cursor-pointer font-semibold text-slate-600 dark:text-slate-300">Nhật ký phản hồi ESP32</summary><div className="mt-2 max-h-56 space-y-1 overflow-auto rounded-xl bg-slate-950 p-3 font-mono text-[11px] text-slate-200">{status?.logs.length ? status.logs.map((entry, i) => <p className="break-words" key={`${entry.time}-${i}`}>{new Date(entry.time * 1000).toLocaleTimeString("vi-VN")} {entry.message}</p>) : "Chưa có phản hồi."}</div></details>
    </>}
  </section>;
}
