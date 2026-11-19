import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AlertOctagon, ChevronDown, Clock, Languages, LogIn, LogOut, Moon, MoreHorizontal, RefreshCw, Settings, Sparkles, Sprout, Sun, Wifi, X } from "lucide-react";
import type { AppMode, DeviceInfo, DeviceStatus, TabId } from "../types";

interface Props {
  navItems: { id: TabId; label: string; icon: React.ReactNode }[];
  tab: TabId;
  onTab: (tab: TabId) => void;
  mode: AppMode;
  onMode: (mode: AppMode) => void;
  devices: DeviceInfo[];
  deviceId: string;
  onDevice: (id: string) => void;
  status: DeviceStatus;
  signal?: number | null;
  account?: string;
  onAccount: () => void;
  onLogout: () => void;
  onEstop: () => void;
  canStop: boolean;
  busy: boolean;
  alertCount: number;
  onRefresh: () => void;
  onSummary: () => void;
  onWeather: () => void;
  theme: string;
  onTheme: () => void;
  lang: string;
  onLanguage: () => void;
}

export default function MobileNavigation(p: Props) {
  const menu = useRef<HTMLDialogElement>(null);
  const header = useRef<HTMLElement>(null);
  const [headerHeight, setHeaderHeight] = useState<number | null>(null);
  useLayoutEffect(() => {
    const element = header.current;
    if (!element) return;
    const measure = () => setHeaderHeight(element.getBoundingClientRect().height);
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    measure();
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 768px)");
    const closeOnDesktop = () => { if (desktop.matches) menu.current?.close(); };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);
  const vi = p.lang === "vi";
  const primary = p.navItems.filter((item) => ["overview", "logs", "config"].includes(item.id) || (p.navItems.length === 2 && item.id === "guide"));
  const secondary = p.navItems.filter((item) => !primary.includes(item));
  const labels: Record<TabId, string> = vi
    ? { overview: "Giám sát", logs: "Nhật ký", config: "Cài đặt", guide: "Hướng dẫn", firmware: "Firmware" }
    : { overview: "Monitor", logs: "Logs", config: "Settings", guide: "Guide", firmware: "Firmware" };
  const run = (action: () => void) => { menu.current?.close(); action(); };
  const statusLabel = p.status === "online" ? (vi ? "Trực tuyến" : "Online")
    : p.status === "offline" ? (vi ? "Mất kết nối" : "Offline") : (vi ? "Đang kết nối" : "Connecting");

  return <>
    <div className="mobile-header-spacer md:hidden" style={headerHeight === null ? undefined : { height: headerHeight }} aria-hidden="true" />
    <header ref={header} className="mobile-header md:hidden">
      <div className="mobile-header-main">
        <div className="mobile-brand">
          <span className="mobile-logo"><Sprout size={21} /></span>
          <span className="mobile-brand-copy"><span className="mobile-brand-title">PlantS</span><span className="mobile-brand-subtitle">Hệ thống tưới cây tự động</span></span>
        </div>
        <div className="mobile-header-actions">
          <button type="button" className="mobile-account" onClick={p.onAccount} title={p.account || (vi ? "Đăng nhập" : "Sign in")}>
            {p.account ? <Settings size={17} /> : <LogIn size={17} />}
            <span>{p.account ? (vi ? "Tài khoản" : "Account") : (vi ? "Đăng nhập" : "Sign in")}</span>
          </button>
          <button type="button" className="mobile-estop" onClick={p.onEstop} disabled={!p.canStop || p.busy}>
            <AlertOctagon size={18} /><span>E-STOP</span>
          </button>
        </div>
      </div>
      <div className="mobile-station-bar">
        <div className="mobile-device-picker">
          <select aria-label={vi ? "Chọn trạm tưới" : "Select station"} value={p.deviceId} onChange={(e) => p.onDevice(e.target.value)}>
            {p.devices.map((device) => <option key={device.id} value={device.id}>{device.name || device.id}</option>)}
          </select>
          <ChevronDown size={14} />
        </div>
        {p.mode === "demo" ? <span className="mobile-status is-demo">{vi ? "Mô phỏng" : "Demo"}</span>
          : <button type="button" className={`mobile-status is-${p.status}`} onClick={() => menu.current?.showModal()}>
            <span className="mobile-status-dot" />{statusLabel}
          </button>}
      </div>
    </header>

    <nav className="mobile-bottom-nav md:hidden" aria-label={vi ? "Điều hướng chính" : "Main navigation"}>
      {primary.map((item) => <button type="button" key={item.id} onClick={() => p.onTab(item.id)} aria-current={p.tab === item.id ? "page" : undefined}>
        <span className="mobile-nav-icon">{item.icon}{item.id === "logs" && p.alertCount > 0 && <span className="mobile-alert-count">{p.alertCount}</span>}</span>
        <span>{labels[item.id]}</span>
      </button>)}
      <button type="button" onClick={() => menu.current?.showModal()} aria-haspopup="dialog" aria-current={secondary.some((item) => item.id === p.tab) ? "page" : undefined}>
        <MoreHorizontal size={21} /><span>{vi ? "Thêm" : "More"}</span>
      </button>
    </nav>

    <dialog ref={menu} className="mobile-menu" aria-labelledby="mobile-menu-title" onClick={(e) => { if (e.target === e.currentTarget) menu.current?.close(); }}>
      <div className="mobile-menu-heading"><div><h2 id="mobile-menu-title">{vi ? "Tiện ích & tài khoản" : "Tools & account"}</h2><p>{p.account || (vi ? "Chưa đăng nhập" : "Not signed in")}</p></div>
        <button type="button" className="mobile-menu-close" onClick={() => menu.current?.close()} aria-label={vi ? "Đóng" : "Close"}><X size={22} /></button>
      </div>
      <div className="mobile-menu-body">
        <section className="mobile-mode-section">
          <h3>{vi ? "Nguồn dữ liệu" : "Data source"}</h3>
          <div className="mobile-mode-switch">{(["live", "demo"] as const).map((mode) => <button key={mode} type="button" aria-pressed={p.mode === mode} onClick={() => p.onMode(mode)}>{mode === "live" ? (vi ? "Hệ thống thực" : "Live system") : (vi ? "Mô phỏng" : "Demo")}</button>)}</div>
          {p.mode === "live" && <p className="mobile-connection-detail"><Wifi size={15} />{statusLabel}{p.status === "online" && p.signal != null ? ` · ${p.signal} dBm` : ""}</p>}
        </section>
        <div className="mobile-menu-links">
          {secondary.map((item) => <button type="button" key={item.id} onClick={() => run(() => p.onTab(item.id))}>{item.icon}<span>{item.label}</span></button>)}
          <button type="button" onClick={() => run(p.onSummary)}><Sparkles size={19} /><span>{vi ? "Tóm tắt nhanh" : "Quick summary"}</span></button>
          <button type="button" onClick={() => run(p.onWeather)}><Clock size={19} /><span>{vi ? "Thời gian & thời tiết" : "Clock & weather"}</span></button>
          {p.mode === "live" && <button type="button" disabled={p.busy} onClick={() => run(p.onRefresh)}><RefreshCw size={19} /><span>{vi ? "Làm mới dữ liệu" : "Refresh data"}</span></button>}
          <button type="button" onClick={p.onTheme}>{p.theme === "dark" ? <Sun size={19} /> : <Moon size={19} />}<span>{vi ? (p.theme === "dark" ? "Giao diện sáng" : "Giao diện tối") : (p.theme === "dark" ? "Light theme" : "Dark theme")}</span></button>
          <button type="button" onClick={p.onLanguage}><Languages size={19} /><span>{vi ? "Ngôn ngữ: Tiếng Việt" : "Language: English"}</span></button>
          {p.mode === "live" && <button type="button" onClick={() => run(p.onAccount)}><Settings size={19} /><span>{vi ? "Tài khoản & đăng nhập" : "Account & sign in"}</span></button>}
          {p.mode === "live" && p.account && <button type="button" onClick={() => run(p.onLogout)}><LogOut size={19} /><span>{vi ? "Đăng xuất" : "Sign out"}</span></button>}
        </div>
      </div>
    </dialog>
  </>;
}
