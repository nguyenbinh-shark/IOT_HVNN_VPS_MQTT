import { useId, useRef, useState } from "react";
import { Camera, Expand, X } from "lucide-react";
import type { Language } from "../utils/i18n";
import { guideScreenshots, type GuideScreenshot } from "../data/guideScreenshots";
import type { GuideText } from "../data/userGuide";

function ScreenshotFigure({ screenshot, lang }: { screenshot: GuideScreenshot; lang: Language }) {
  const modal = useRef<HTMLDialogElement>(null);
  const identifier = useId();
  const [selected, setSelected] = useState<number | null>(null);
  const text = (value: GuideText) => value[lang === "vi" ? 0 : 1];
  const ui = (vi: string, en: string) => lang === "vi" ? vi : en;
  const title = text(screenshot.title);

  const picture = (enlarged = false) => (
    <div className="relative isolate" style={{ aspectRatio: `${screenshot.width} / ${screenshot.height}`, minWidth: enlarged ? screenshot.width : undefined }}>
      <img src={screenshot.src} width={screenshot.width} height={screenshot.height} alt={title} loading="lazy" decoding="async" className="block h-auto w-full" />
      {screenshot.callouts.map((callout, index) => (
        <button key={index} type="button" title={text(callout.title)} aria-label={`${index + 1}. ${text(callout.title)}`}
          aria-pressed={selected === index} aria-controls={`${identifier}-steps`}
          onClick={() => setSelected(index)}
          style={{ left: `clamp(16px, ${callout.x}%, calc(100% - 16px))`, top: `clamp(16px, ${callout.y}%, calc(100% - 16px))` }}
          className={`absolute z-10 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white text-xs font-extrabold text-white shadow-[0_1px_6px_#0009] sm:h-8 sm:w-8 sm:text-sm ${selected === index ? "bg-rose-700 ring-4 ring-amber-300" : "bg-rose-600 hover:bg-rose-700"}`}>
          {index + 1}
        </button>
      ))}
    </div>
  );

  return <figure className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
    <figcaption className="flex items-start justify-between gap-3 border-b border-slate-200 p-4">
      <div className="min-w-0"><p className="flex items-start gap-2 text-sm font-bold leading-6 text-slate-800"><Camera className="mt-1 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />{title}</p><p className="mt-1 text-xs leading-5 text-slate-500">{ui("Ảnh chụp giao diện web · Giá trị trong ảnh là ví dụ lúc chụp", "Actual website screenshot · Captured readings are examples")}</p></div>
      <button type="button" onClick={() => modal.current?.showModal()} aria-label={`${ui("Phóng to ảnh", "Enlarge screenshot")}: ${title}`} className="shrink-0 rounded-lg border border-slate-300 bg-white p-2 text-slate-600 hover:bg-slate-100"><Expand className="h-4 w-4" /></button>
    </figcaption>
    <div className="overflow-hidden bg-white">{picture()}</div>
    <div className="border-t border-slate-200 p-4">
      <p className="mb-3 text-xs font-semibold text-slate-600">{ui("Đọc theo số trên ảnh. Có thể bấm số để tô sáng chú thích tương ứng.", "Follow the numbers in the screenshot. Select a number to highlight its explanation.")}</p>
      <ol id={`${identifier}-steps`} className="space-y-2">
        {screenshot.callouts.map((callout, index) => <li key={index} className={`flex gap-3 rounded-xl border p-3 ${selected === index ? "border-emerald-300 bg-emerald-50" : "border-transparent"}`}>
          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-rose-600 text-xs font-bold text-white" aria-hidden="true">{index + 1}</span>
          <div className="min-w-0"><h3 className="text-sm font-bold leading-6 text-slate-800">{text(callout.title)}</h3><p className="mt-1 text-sm leading-7 text-slate-600">{text(callout.description)}</p></div>
        </li>)}
      </ol>
      {screenshot.note && <p className="mt-3 rounded-lg bg-slate-100 p-3 text-xs leading-6 text-slate-600">{text(screenshot.note)}</p>}
    </div>
    <dialog ref={modal} aria-labelledby={`${identifier}-modal-title`} onClick={(event) => { if (event.target === event.currentTarget) modal.current?.close(); }} className="fixed inset-0 m-auto max-h-[94vh] w-[96vw] max-w-7xl overflow-auto rounded-2xl border border-slate-200 bg-white p-0 text-slate-800 shadow-xl backdrop:bg-slate-950/70">
      <div className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-slate-200 bg-white p-4"><h3 id={`${identifier}-modal-title`} className="text-sm font-bold">{title}</h3><button type="button" onClick={() => modal.current?.close()} aria-label={ui("Đóng ảnh phóng to", "Close enlarged screenshot")} className="shrink-0 rounded-lg p-2 hover:bg-slate-100"><X className="h-5 w-5" /></button></div>
      <div className="overflow-auto" role="region" aria-label={title} tabIndex={0}>{picture(true)}</div>
      <div className="space-y-2 p-4 text-sm leading-7 text-slate-700" aria-live="polite">
        {selected !== null ? <p><strong>{selected + 1}. {text(screenshot.callouts[selected].title)}: </strong>{text(screenshot.callouts[selected].description)}</p> : <p>{ui("Bấm một số trên ảnh để đọc chú thích. Vuốt ngang nếu ảnh rộng hơn màn hình.", "Select a number for its explanation. Scroll horizontally if the image is wider than the screen.")}</p>}
        <p className="text-xs text-slate-500">{ui("Các nút trong ảnh là ảnh tĩnh. Bấm số chú thích không gửi lệnh xuống thiết bị. Nhấn Esc để đóng.", "Controls in the image are static. Annotation markers do not send device commands. Press Esc to close.")}</p>
      </div>
    </dialog>
  </figure>;
}

export default function GuideScreenshots({ sectionId, lang }: { sectionId: string; lang: Language }) {
  const screenshots = guideScreenshots[sectionId] ?? [];
  return <div className="mb-6 space-y-5">{screenshots.map((screenshot) => <ScreenshotFigure key={screenshot.id} screenshot={screenshot} lang={lang} />)}</div>;
}
