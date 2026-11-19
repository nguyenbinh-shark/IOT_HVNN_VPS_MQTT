import { useState } from "react";
import { BookOpen, ChevronDown, Info, Search, X } from "lucide-react";
import { useThemeLanguage } from "../context/ThemeLanguageContext";
import { guideGlossary, guideSections, type GuideText } from "../data/userGuide";
import GuideScreenshots from "./GuideScreenshots";
import { guideScreenshotCount, guideScreenshots } from "../data/guideScreenshots";

function normalizeSearch(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase().trim();
}

export default function GuideTab() {
  const { lang } = useThemeLanguage();
  const text = (pair: GuideText) => pair[lang === "vi" ? 0 : 1];
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(["start", "manual", "auto"]));
  const needle = normalizeSearch(query);
  // Search both languages so technical terms remain discoverable after switching VI/EN.
  const matches = (values: readonly string[]) => !needle || normalizeSearch(values.join(" ")).includes(needle);
  const sections = guideSections.filter((section) => matches([
    ...section.title, ...section.summary, ...section.steps.flat(), ...(section.example ?? []), ...(section.note ?? []),
    ...(guideScreenshots[section.id] ?? []).flatMap((shot) => [...shot.title, ...(shot.note ?? []), ...shot.callouts.flatMap((callout) => [...callout.title, ...callout.description])]),
  ]));
  const glossary = guideGlossary.filter((entry) => matches([entry.term, ...entry.meaning]));
  const ui = (vi: string, en: string) => lang === "vi" ? vi : en;

  const jumpTo = (id: string) => {
    setExpanded((previous) => new Set(previous).add(id));
    requestAnimationFrame(() => {
      const heading = document.getElementById(`guide-heading-${id}`);
      heading?.focus({ preventScroll: true });
      heading?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    });
  };

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 sm:p-6" aria-labelledby="guide-title">
        <div className="flex items-start gap-3">
          <BookOpen className="mt-1 h-6 w-6 shrink-0 text-emerald-700" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">{ui("Tài liệu vận hành", "Operating handbook")}</p>
            <h1 id="guide-title" className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900">{ui("Hướng dẫn sử dụng", "User guide")}</h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-700">{ui(
              "Hướng dẫn theo các nút và màn hình thật của web: Giám sát & Điều khiển, Nhật ký & Cảnh báo và Cài đặt. Đọc số đánh dấu trên ảnh, xem chú thích rồi thực hiện các bước ở giao diện đang dùng.",
              "Follow the actual controls and screens: Monitor & Control, Logs & Alerts, and Settings. Match each numbered marker with its explanation, then follow the steps in the live interface.",
            )}</p>
            <p className="mt-3 text-xs font-semibold text-emerald-800">{ui(`${guideSections.length} mục hướng dẫn · ${guideScreenshotCount} ảnh giao diện có chú thích · ${guideGlossary.length} thuật ngữ`, `${guideSections.length} chapters · ${guideScreenshotCount} annotated UI screenshots · ${guideGlossary.length} terms`)}</p>
            <p className="mt-3 max-w-3xl text-xs leading-6 text-slate-600">{ui("Ảnh gốc chụp giao diện tiếng Việt; tên trạm, số liệu và ngày giờ là ví dụ ghi lại khi thử giao diện, không cập nhật trực tiếp. Ảnh Demo được ghi chú riêng. Sim Python hiện dùng mã riêng sim_stm32_local_01; khi vận hành cần chọn đúng trạm của bạn.", "Original screenshots show the Vietnamese interface. Station names, readings and dates are recorded examples, not live data. Demo screenshots are labeled. The Python simulator now uses sim_stm32_local_01; select your own station when operating the system.")}</p>
          </div>
        </div>
      </section>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
        <label htmlFor="guide-search" className="block text-sm font-bold text-slate-800">{ui("Bạn muốn tìm hiểu điều gì?", "What would you like to learn?")}</label>
        <div className="relative">
          <Search className="absolute left-3 top-3 h-4 w-4 text-slate-500" aria-hidden="true" />
          <input id="guide-search" type="search" value={query} onChange={(event) => setQuery(event.target.value)}
            placeholder={ui("Tìm chức năng hoặc thuật ngữ: mở van, VPD, ngâm, MQTT…", "Search a feature or term: valve, VPD, soak, MQTT…")}
            className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-12 text-sm" />
          {query && <button type="button" onClick={() => setQuery("")} aria-label={ui("Xóa tìm kiếm", "Clear search")}
            className="absolute right-2 top-1.5 rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X className="h-4 w-4" /></button>}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <p role="status">{ui(`${sections.length} mục hướng dẫn và ${glossary.length} thuật ngữ${needle ? " phù hợp" : " có thể tra cứu"}`, `${sections.length} chapters and ${glossary.length} terms${needle ? " match" : " available"}`)}</p>
          <div className="flex gap-3">
            <button type="button" onClick={() => setExpanded(new Set(guideSections.map((section) => section.id)))} className="rounded px-1 py-1 font-semibold text-emerald-700 hover:underline">{ui("Mở tất cả", "Expand all")}</button>
            <button type="button" disabled={!!needle} onClick={() => setExpanded(new Set())} className="rounded px-1 py-1 font-semibold text-slate-600 hover:underline disabled:opacity-40">{ui("Thu gọn", "Collapse all")}</button>
          </div>
        </div>
      </div>

      {sections.length === 0 && glossary.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <p className="font-bold text-slate-800">{ui("Chưa tìm thấy nội dung phù hợp", "No matching content")}</p>
          <p className="mt-2 text-sm text-slate-500">{ui("Thử từ ngắn hơn hoặc từ không dấu, ví dụ: do am, luu luong, VPD.", "Try a shorter word, such as moisture, flow or VPD.")}</p>
          <button type="button" onClick={() => setQuery("")} className="mt-4 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white">{ui("Xem toàn bộ hướng dẫn", "Show the whole guide")}</button>
        </div>
      ) : (
        <div className="grid items-start gap-5 xl:grid-cols-[220px_minmax(0,1fr)]">
          <nav aria-label={ui("Mục lục hướng dẫn", "Guide contents")} className="rounded-2xl border border-slate-200 bg-white p-4 xl:sticky xl:top-20">
            <p className="mb-3 text-xs font-extrabold uppercase tracking-wider text-slate-500">{ui("Trong hướng dẫn này", "In this guide")}</p>
            <div className="grid gap-1 sm:grid-cols-2 xl:grid-cols-1">
              {sections.map((section) => <button key={section.id} type="button" onClick={() => jumpTo(section.id)}
                className="rounded-lg px-2 py-2 text-left text-xs font-semibold leading-5 text-slate-700 hover:bg-emerald-50 hover:text-emerald-800">{text(section.title)}</button>)}
              {glossary.length > 0 && <button type="button" onClick={() => jumpTo("glossary")} className="rounded-lg px-2 py-2 text-left text-xs font-bold leading-5 text-emerald-700 hover:bg-emerald-50">{ui("Tra cứu thuật ngữ kỹ thuật", "Technical glossary")} →</button>}
            </div>
          </nav>

          <div className="min-w-0 space-y-4">
            {sections.map((section) => {
              const isOpen = !!needle || expanded.has(section.id);
              return (
                <section key={section.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                  <h2>
                    <button type="button" id={`guide-heading-${section.id}`} aria-expanded={isOpen} aria-controls={`guide-body-${section.id}`}
                      onClick={() => setExpanded((previous) => { const next = new Set(previous); if (next.has(section.id)) next.delete(section.id); else next.add(section.id); return next; })}
                      disabled={!!needle}
                      className="flex w-full scroll-mt-5 items-start justify-between gap-4 p-5 text-left disabled:cursor-default sm:p-6">
                      <span><span className="block text-base font-bold text-slate-900">{text(section.title)}</span><span className="mt-1 block text-sm font-normal leading-6 text-slate-500">{text(section.summary)}</span></span>
                      <ChevronDown className={`mt-1 h-5 w-5 shrink-0 text-emerald-700 transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden="true" />
                    </button>
                  </h2>
                  <div id={`guide-body-${section.id}`} hidden={!isOpen} className="border-t border-slate-100 px-5 pb-5 pt-4 sm:px-6 sm:pb-6">
                    <GuideScreenshots sectionId={section.id} lang={lang} />
                    <ol className="list-decimal space-y-3 pl-5 text-sm leading-7 text-slate-700 marker:font-bold marker:text-emerald-700">
                      {section.steps.map((step, index) => <li key={index} className="pl-1">{text(step)}</li>)}
                    </ol>
                    {section.example && <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm leading-7 text-slate-700"><p className="mb-1 font-bold text-emerald-800">{ui("Ví dụ minh họa", "Worked example")}</p>{text(section.example)}</div>}
                    {section.note && <div className="mt-4 flex gap-2 rounded-xl bg-slate-50 p-4 text-xs leading-6 text-slate-600"><Info className="mt-1 h-4 w-4 shrink-0" aria-hidden="true" /><p>{text(section.note)}</p></div>}
                  </div>
                </section>
              );
            })}

            {glossary.length > 0 && <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6" aria-labelledby="guide-heading-glossary">
              <h2 id="guide-heading-glossary" tabIndex={-1} className="scroll-mt-5 text-lg font-bold text-slate-900">{ui("Tra cứu thuật ngữ kỹ thuật", "Technical glossary")}</h2>
              <p className="mt-1 mb-5 text-sm leading-6 text-slate-500">{ui("Giải thích theo ngữ cảnh của hệ thống tưới. Dùng ô tìm kiếm phía trên để tra nhanh, có hỗ trợ tiếng Việt không dấu.", "Definitions in the irrigation system context. Use the search box above to find a term in either language.")}</p>
              <dl className="divide-y divide-slate-200">
                {glossary.map((entry) => <div key={entry.term} className="grid gap-2 py-4 first:pt-0 last:pb-0 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] sm:gap-5">
                  <dt className="break-words text-sm font-bold leading-6 text-emerald-800">{entry.term}</dt>
                  <dd className="text-sm leading-7 text-slate-700">{text(entry.meaning)}</dd>
                </div>)}
              </dl>
            </section>}
          </div>
        </div>
      )}
    </div>
  );
}
