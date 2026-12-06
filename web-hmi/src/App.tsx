import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  BookOpen,
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Clock,
  Cpu,
  Languages,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  Moon,
  RefreshCw,
  Settings,
  Sliders,
  Sparkles,
  Sprout,
  Sun,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { useThemeLanguage } from "./context/ThemeLanguageContext";
import type {
  AlertItem,
  AppMode,
  AuthSession,
  CommandAction,
  CommandRecord,
  ControlMode,
  DeviceInfo,
  DeviceStatus,
  IrrigationEvent,
  MqttMessageLog,
  SelectedSensor,
  SystemConfig,
  TabId,
  TelemetrySample,
  UserRole,
  WeatherData,
  WeatherLocation,
} from "./types";
import { DEFAULT_CONFIG, EVENT_META, formatRowName, normalizeRole, ROLE_META } from "./types";
import { BackendApi, connectRealtimeSocket } from "./services/api";
import { getTokenRemainingMs, isTokenExpired, readStoredAuthSession } from "./utils/authSession";
import {
  calcVpdKpa,
  createDemoAlerts,
  createDemoEvents,
  createDemoHistory,
  exportTelemetryCsv,
} from "./utils/demoSimulator";
import {
  DEFAULT_WEATHER_LOCATION,
  describeWmoWeather,
  fetchRegionalWeather,
  formatClockHms,
  formatDateShortVi,
  searchWeatherLocations,
} from "./utils/weather";
import OverviewTab from "./components/OverviewTab";
import MobileNavigation from "./components/MobileNavigation";
import LogsTab from "./components/LogsTab";
import ConfigTab from "./components/ConfigTab";
import FirmwarePanel from "./components/FirmwarePanel";
import { scheduleError } from "./utils/rowASchedule";
import { ConfirmActionModal, ConnectBackendModal, CsvExportModal, QuickSummaryModal, SensorInfoModal } from "./components/Modals";
import DetailedChartModal, { ChartMetric } from "./components/DetailedChartModal";
import { readRememberedTab, usePagePosition } from "./utils/usePagePosition";
import { WeatherGlyph } from "./components/WeatherForecastCard";

const IS_VPS_HOSTED = typeof __VPS_HOSTED__ !== "undefined" && __VPS_HOSTED__;
const GuideTab = lazy(() => import("./components/GuideTab"));
// Ẩn các nút đặt lại (reset) lượng nước tích lũy trên UI để tránh bấm nhầm.
const SHOW_WATER_RESET_BUTTONS = false;

const STORAGE_KEYS = {
  mode: "TOMATO_UI_MODE",
  url: "TOMATO_BACKEND_URL",
  auth: "TOMATO_AUTH_SESSION",
  device: "TOMATO_DEVICE_ID",
  confirmControl: "TOMATO_CONFIRM_BEFORE_CONTROL",
  weatherLocation: "TOMATO_WEATHER_LOCATION",
  lastActiveTime: "TOMATO_LAST_ACTIVE_TIME",
};

export default function App() {
  const { theme, toggleTheme, lang, toggleLang, t } = useThemeLanguage();
  const [tab, setTab] = useState<TabId>(readRememberedTab);
  const mainContentRef = useRef<HTMLElement | null>(null);
  usePagePosition(tab, mainContentRef);
  const [mode, setMode] = useState<AppMode>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.mode);
    if (saved === "live" || saved === "demo") return saved;
    return IS_VPS_HOSTED ? "live" : "demo";
  });

  const [apiUrl, setApiUrl] = useState<string>(() => {
    return (
      localStorage.getItem(STORAGE_KEYS.url) ||
      import.meta.env.VITE_API_BASE_URL ||
      (typeof window !== "undefined" ? window.location.origin : "http://127.0.0.1:10000")
    );
  });

  const initialSessionExpiredRef = useRef(false);
  const [auth, setAuth] = useState<AuthSession | null>(() => {
    const { session, expired } = readStoredAuthSession(STORAGE_KEYS.auth);
    initialSessionExpiredRef.current = expired;
    return session;
  });
  const authTokenRef = useRef<string>(auth?.token ?? "");
  authTokenRef.current = auth?.token ?? "";
  const lastSessionVerifyRef = useRef<number>(0);
  const [demoRole, setDemoRole] = useState<UserRole>("admin");

  const [deviceId, setDeviceId] = useState(() => localStorage.getItem(STORAGE_KEYS.device) || "stm32_01");
  const userPickedDeviceRef = useRef(false);
  const [devices, setDevices] = useState<DeviceInfo[]>([{ id: "stm32_01", name: "STM32 + 4G Vườn Cà Chua", status: "waiting" }]);
  const [deviceStatus, setDeviceStatus] = useState<DeviceStatus>("waiting");
  const [wsConnected, setWsConnected] = useState(false);

  // State cho Live Backend
  const [liveLatest, setLiveLatest] = useState<TelemetrySample | null>(null);
  const [liveHistory, setLiveHistory] = useState<TelemetrySample[]>([]);
  const [liveEvents, setLiveEvents] = useState<IrrigationEvent[]>([]);
  const [liveMqttMessages, setLiveMqttMessages] = useState<MqttMessageLog[]>([]);
  const [liveAlerts, setLiveAlerts] = useState<AlertItem[]>([]);
  const [clearedAlertIds, setClearedAlertIds] = useState<Set<string | number>>(() => new Set());
  const [localClearedAtMs, setLocalClearedAtMs] = useState<number>(0);
  const [liveCommands, setLiveCommands] = useState<CommandRecord[]>([]);
  const [liveUserHistory, setLiveUserHistory] = useState<{ id: string | number; performer_name?: string | null; event_type: string; description: string; timestamp: string }[]>([]);

  // State cho Demo tại chỗ
  const [demoHistory, setDemoHistory] = useState<TelemetrySample[]>(() => createDemoHistory());
  const [demoEvents, setDemoEvents] = useState<IrrigationEvent[]>(() => createDemoEvents());
  const [demoAlerts, setDemoAlerts] = useState<AlertItem[]>(() => createDemoAlerts());
  const [demoCommands, setDemoCommands] = useState<CommandRecord[]>([]);
  const [demoUserHistory, setDemoUserHistory] = useState<{ id: string | number; performer_name?: string | null; event_type: string; description: string; timestamp: string }[]>([
    {
      id: 1,
      performer_name: "Admin",
      event_type: "USER_LOGIN",
      description: "Tài khoản admin@farm.vn đăng nhập hệ thống",
      timestamp: new Date().toISOString(),
    },
  ]);

  const [config, setConfigState] = useState<SystemConfig>(DEFAULT_CONFIG);
  const configDirtyRef = useRef(false);
  const configVersionRef = useRef(0);
  const configSavingRef = useRef(false);
  const setConfig = useCallback<React.Dispatch<React.SetStateAction<SystemConfig>>>((next) => {
    configDirtyRef.current = true;
    configVersionRef.current += 1;
    setConfigState(next);
  }, []);
  useEffect(() => {
    configDirtyRef.current = false;
    configVersionRef.current += 1;
    setConfigState(DEFAULT_CONFIG);
  }, [deviceId, mode, apiUrl]);
  const [confirmControl, setConfirmControl] = useState<boolean>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.confirmControl);
    return saved === null ? true : saved === "true";
  });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [dismissedFaultKey, setDismissedFaultKey] = useState("");
  const [nowTickMs, setNowTickMs] = useState(() => Date.now());

  // Trạng thái dự báo thời tiết khu vực (Open-Meteo, lưu vị trí trong localStorage)
  const [weatherLocation, setWeatherLocation] = useState<WeatherLocation>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.weatherLocation);
      if (raw) {
        const parsed = JSON.parse(raw) as WeatherLocation;
        if (typeof parsed?.lat === "number" && typeof parsed?.lon === "number" && parsed?.name) {
          return parsed;
        }
      }
    } catch {
      // Bỏ qua lỗi đọc JSON localStorage
    }
    return DEFAULT_WEATHER_LOCATION;
  });
  const [weatherData, setWeatherData] = useState<WeatherData | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState("");

  // Modal xuất dữ liệu CSV theo khoảng thời gian
  const [csvModalOpen, setCsvModalOpen] = useState(false);

  // Khoảng thời gian vắng mặt (ms) kể từ lần truy cập / tương tác trước
  const [absenceDurationText, setAbsenceDurationText] = useState<string | null>(null);
  const lastActiveTimestampRef = useRef<number>(
    (() => {
      try {
        const s = localStorage.getItem(STORAGE_KEYS.lastActiveTime);
        const ms = s ? parseInt(s, 10) : NaN;
        return Number.isFinite(ms) ? ms : Date.now();
      } catch {
        return Date.now();
      }
    })()
  );

  // Chỉ tự động mở bảng tóm tắt khi người dùng vắng mặt từ 1 giờ trở lên (1h, 3h, 1 ngày, 2 ngày...)
  // Hoàn toàn không tự động mở khi vừa làm mới trang (F5) hoặc vừa truy cập cách đây ít phút!
  const [summaryOpen, setSummaryOpen] = useState<boolean>(() => {
    try {
      const lastActiveStr = localStorage.getItem(STORAGE_KEYS.lastActiveTime);
      if (!lastActiveStr) {
        localStorage.setItem(STORAGE_KEYS.lastActiveTime, Date.now().toString());
        return false;
      }
      const lastActiveMs = parseInt(lastActiveStr, 10);
      if (Number.isNaN(lastActiveMs)) {
        localStorage.setItem(STORAGE_KEYS.lastActiveTime, Date.now().toString());
        return false;
      }
      const diffMs = Date.now() - lastActiveMs;
      const ONE_HOUR_MS = 60 * 60 * 1000;
      return diffMs >= ONE_HOUR_MS;
    } catch {
      return false;
    }
  });

  // Tính chuỗi thời gian vắng mặt và duy trì cập nhật mốc hoạt động
  useEffect(() => {
    try {
      const lastActiveStr = localStorage.getItem(STORAGE_KEYS.lastActiveTime);
      if (lastActiveStr) {
        const lastActiveMs = parseInt(lastActiveStr, 10);
        if (!Number.isNaN(lastActiveMs)) {
          const diffMs = Math.max(0, Date.now() - lastActiveMs);
          const hours = Math.floor(diffMs / (1000 * 60 * 60));
          if (hours >= 24) {
            const days = Math.floor(hours / 24);
            const remainH = hours % 24;
            setAbsenceDurationText(remainH > 0 ? `${days} ngày ${remainH} giờ` : `${days} ngày`);
          } else if (hours >= 1) {
            setAbsenceDurationText(`${hours} giờ`);
          } else {
            const mins = Math.max(1, Math.floor(diffMs / (1000 * 60)));
            setAbsenceDurationText(`${mins} phút`);
          }
        }
      }
      // Định kỳ cập nhật mốc hoạt động mỗi phút để không tính vắng mặt khi đang xem
      const interval = setInterval(() => {
        localStorage.setItem(STORAGE_KEYS.lastActiveTime, Date.now().toString());
      }, 60000);
      return () => clearInterval(interval);
    } catch {
      // ignore
    }
  }, []);
  const [selectedSensor, setSelectedSensor] = useState<SelectedSensor | null>(null);
  const [chartModalOpen, setChartModalOpen] = useState(false);
  const [chartModalMetric, setChartModalMetric] = useState<ChartMetric>("soil");

  const handleOpenChart = (metric: ChartMetric = "soil") => {
    setChartModalMetric(metric);
    setChartModalOpen(true);
  };
  const [connectModalOpen, setConnectModalOpen] = useState(false);
  const [authError, setAuthError] = useState("");
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    action: CommandAction;
    row?: number;
    title: string;
    description: string;
    danger?: boolean;
  }>({ open: false, action: "start", title: "", description: "" });

  const handleSessionExpired = useCallback((failedToken?: string) => {
    if (!authTokenRef.current) return;
    if (failedToken && authTokenRef.current !== failedToken) return;
    authTokenRef.current = "";
    try {
      localStorage.removeItem(STORAGE_KEYS.auth);
    } catch {
      // Ignore storage errors
    }
    setAuth(null);
    setLiveMqttMessages([]);
    setNotice("");
    setErrorMsg("Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.");
  }, []);

  const api = useMemo(
    () => new BackendApi(apiUrl, auth?.token ?? "", handleSessionExpired),
    [apiUrl, auth?.token, handleSessionExpired]
  );

  useEffect(() => {
    if (initialSessionExpiredRef.current) {
      initialSessionExpiredRef.current = false;
      if (mode === "live") {
        setErrorMsg("Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.");
      }
    }
  }, [mode]);

  // Lưu mode & deviceId đang theo dõi vào localStorage
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.mode, mode);
  }, [mode]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.device, deviceId);
  }, [deviceId]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.confirmControl, String(confirmControl));
  }, [confirmControl]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.weatherLocation, JSON.stringify(weatherLocation));
  }, [weatherLocation]);

  // Tự ẩn thông báo thao tác / cảnh báo tạm sau vài giây để không che góc màn hình lâu
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 4500);
    return () => clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    if (!errorMsg) return;
    const t = setTimeout(() => setErrorMsg(""), 6000);
    return () => clearTimeout(t);
  }, [errorMsg]);

  // Đồng hồ thời gian thực 1 giây (cập nhật cả giao diện đồng hồ và tuổi gói tin STM32)
  useEffect(() => {
    const t = setInterval(() => setNowTickMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const refreshWeather = useCallback(
    async (loc: WeatherLocation = weatherLocation, signal?: AbortSignal) => {
      setWeatherLoading(true);
      setWeatherError("");
      try {
        const next = await fetchRegionalWeather(loc, signal);
        if (!signal?.aborted) {
          setWeatherData(next);
        }
      } catch (err) {
        if (!signal?.aborted) {
          setWeatherError(
            err instanceof Error
              ? `Không tải được thời tiết khu vực (${err.message}).`
              : "Không tải được thời tiết khu vực."
          );
        }
      } finally {
        if (!signal?.aborted) {
          setWeatherLoading(false);
        }
      }
    },
    [weatherLocation]
  );

  useEffect(() => {
    const ctrl = new AbortController();
    void refreshWeather(weatherLocation, ctrl.signal);
    const interval = setInterval(() => {
      void refreshWeather(weatherLocation);
    }, 15 * 60_000);
    return () => {
      ctrl.abort();
      clearInterval(interval);
    };
  }, [weatherLocation, refreshWeather]);

  const handleUseGpsWeather = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setErrorMsg("Trình duyệt không hỗ trợ định vị GPS.");
      return;
    }
    setWeatherLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(4));
        const lon = Number(pos.coords.longitude.toFixed(4));
        setWeatherLocation({
          name: "Vị trí hiện tại (GPS)",
          region: `${lat.toFixed(2)}°N, ${lon.toFixed(2)}°E`,
          lat,
          lon,
          isGps: true,
        });
        setNotice("Đã cập nhật khu vực dự báo theo tọa độ GPS.");
      },
      () => {
        setWeatherLoading(false);
        setErrorMsg("Không lấy được quyền truy cập vị trí GPS từ trình duyệt.");
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  }, []);

  const scrollToWeatherCard = useCallback(() => {
    setTab("overview");
    setTimeout(() => {
      document.getElementById("weather-forecast-card")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  }, []);

  const verifySession = useCallback(
    async (force = false) => {
      if (mode !== "live") return;
      const currentToken = auth?.token;
      if (!currentToken) return;
      if (isTokenExpired(currentToken)) {
        handleSessionExpired(currentToken);
        return;
      }
      const now = Date.now();
      if (!force && now - lastSessionVerifyRef.current < 15_000) return;
      lastSessionVerifyRef.current = now;
      try {
        const me = await api.getMe();
        if (!me || authTokenRef.current !== currentToken) return;
        const displayName = me.name || me.username;
        setAuth((prev) => {
          if (!prev || prev.token !== currentToken) return prev;
          if (prev.role === me.role && prev.username === displayName) return prev;
          const next: AuthSession = { ...prev, username: displayName, role: me.role };
          try {
            localStorage.setItem(STORAGE_KEYS.auth, JSON.stringify(next));
          } catch {
            // Ignore storage errors
          }
          return next;
        });
      } catch {
        // 401 đã được onUnauthorized xử lý; bỏ qua lỗi mạng/5xx để không đăng xuất nhầm khi mất kết nối tạm thời
      }
    },
    [api, auth?.token, handleSessionExpired, mode]
  );

  // Tải dữ liệu REST từ Backend khi ở chế độ Live
  const refreshLive = useCallback(async () => {
    if (mode !== "live") return;
    const configVersion = configVersionRef.current;
    try {
      const [devRes, latRes, hisRes, evtRes, alertRes, cmdRes, cfgRes, mqttRes, histRes] = await Promise.all([
        api.getDevices().catch(() => null),
        api.getLatest(deviceId).catch(() => null),
        api.getHistory(deviceId, 120).catch(() => null),
        api.getEvents(deviceId, 50).catch(() => null),
        api.getAlerts(deviceId, 30).catch(() => null),
        api.getCommands(deviceId, 30).catch(() => null),
        api.getConfig(deviceId).catch(() => null),
        auth?.token && normalizeRole(auth.role) === "admin"
          ? api.getMqttMessages(deviceId, 50).catch(() => null)
          : Promise.resolve(null),
        api.getUserHistory(30).catch(() => null),
        auth?.token ? verifySession(false) : Promise.resolve(),
      ]);

      if (devRes && devRes.length > 0) {
        setDevices(devRes);
        setDeviceId((curr) => {
          const found = devRes.find((d) => d.id === curr);
          const onlineDev = devRes.find((d) => d.status === "online");
          if (!found) {
            return onlineDev?.id ?? devRes[0].id;
          }
          if (!userPickedDeviceRef.current && found.status !== "online" && onlineDev) {
            return onlineDev.id;
          }
          return curr;
        });
      }
      if (latRes) {
        if (latRes.status === "online" || latRes.status === "offline") {
          setDeviceStatus(latRes.status);
        } else {
          setDeviceStatus(latRes.telemetry ? "online" : "waiting");
        }
        if (latRes.telemetry) setLiveLatest(latRes.telemetry);
      }
      if (hisRes) setLiveHistory(hisRes);
      if (evtRes) setLiveEvents(evtRes);
      setLiveMqttMessages(mqttRes ?? []);
      if (alertRes) setLiveAlerts(alertRes);
      if (cmdRes) setLiveCommands(cmdRes);
      if (histRes) setLiveUserHistory(histRes);
      if (cfgRes && !configDirtyRef.current && !configSavingRef.current && configVersion === configVersionRef.current) {
        setConfigState((prev) => ({ ...DEFAULT_CONFIG, ...prev, ...cfgRes }));
      }
      setErrorMsg((prev) => (/hết hạn/i.test(prev) ? prev : ""));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Không kết nối được tới Backend");
    }
  }, [api, auth?.role, auth?.token, deviceId, mode, verifySession]);

  // Xác thực lại phiên khi mở lại/đổi token, hẹn giờ hết hạn JWT và kiểm tra khi quay lại tab
  useEffect(() => {
    if (mode !== "live" || !auth?.token) return;
    const currentToken = auth.token;
    if (isTokenExpired(currentToken)) {
      handleSessionExpired(currentToken);
      return;
    }
    void verifySession(true);

    let timer: ReturnType<typeof setTimeout> | null = null;
    const scheduleExpiryTimer = () => {
      const remaining = getTokenRemainingMs(currentToken);
      if (remaining === null) return;
      if (remaining <= 0) {
        handleSessionExpired(currentToken);
        return;
      }
      const MAX_TIMEOUT_MS = 2_147_483_647;
      timer = setTimeout(() => {
        if (isTokenExpired(currentToken)) {
          handleSessionExpired(currentToken);
        } else {
          scheduleExpiryTimer();
        }
      }, Math.min(remaining, MAX_TIMEOUT_MS));
    };
    scheduleExpiryTimer();

    const checkOnResume = () => {
      if (document.visibilityState && document.visibilityState !== "visible") return;
      if (isTokenExpired(currentToken)) {
        handleSessionExpired(currentToken);
      } else {
        void verifySession(false);
      }
    };
    document.addEventListener("visibilitychange", checkOnResume);
    window.addEventListener("focus", checkOnResume);

    return () => {
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", checkOnResume);
      window.removeEventListener("focus", checkOnResume);
    };
  }, [apiUrl, auth?.token, handleSessionExpired, mode, verifySession]);

  // Đồng bộ trạng thái đăng nhập / đăng xuất giữa nhiều tab trình duyệt
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEYS.auth && e.key !== null) return;
      if (!e.newValue) {
        authTokenRef.current = "";
        setAuth(null);
        setLiveMqttMessages([]);
        return;
      }
      const { session, expired } = readStoredAuthSession(STORAGE_KEYS.auth);
      authTokenRef.current = session?.token ?? "";
      setAuth(session);
      if (!session) {
        setLiveMqttMessages([]);
        if (expired && mode === "live") {
          setErrorMsg("Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.");
        }
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [mode]);

  useEffect(() => {
    if (mode !== "live") {
      setWsConnected(false);
      return;
    }
    refreshLive();
    const timer = setInterval(refreshLive, 30_000);
    const disconnectWs = connectRealtimeSocket(apiUrl, {
      deviceId,
      onConnectionChange: setWsConnected,
      onStatus: (st) => setDeviceStatus(st),
      onTelemetry: (sample) => {
        setLiveLatest(sample);
        setLiveHistory((prev) => [...prev.slice(-119), sample]);
        setDeviceStatus("online");
      },
      onEvent: (ev) => {
        setLiveEvents((prev) => [ev, ...prev.slice(0, 49)]);
        if (ev.type === "fault_cleared") {
          setLiveAlerts((prev) => {
            setClearedAlertIds((ids) => {
              const next = new Set(ids);
              prev.forEach((a) => next.add(a.id));
              return next;
            });
            return prev;
          });
          return;
        }
        const isFault =
          ev.type.startsWith("ERROR_") || ev.type === "tank_empty" || ev.type === "max_time" || ev.type === "sensor_fault";
        if (isFault) {
          const meta = EVENT_META[ev.type];
          const rowText = ev.row && ev.row > 0 ? ` tại ${formatRowName(ev.row)}` : "";
          setLiveAlerts((prev) => [
            {
              id: `ws-${ev.id}-${Date.now()}`,
              device_id: deviceId,
              type: ev.type,
              message: `${meta?.label ?? ev.type}${rowText}`,
              timestamp: ev.recorded_at || new Date().toISOString(),
            },
            ...prev,
          ]);
        }
      },
    });

    return () => {
      clearInterval(timer);
      disconnectWs();
    };
  }, [apiUrl, deviceId, mode, refreshLive]);

  // Vòng mô phỏng Demo: hỗ trợ cả AUTO (tự bật van + bơm theo ngưỡng) lẫn THỦ CÔNG (bơm đang bật)
  const evaluateDemoAuto = useCallback(
    (sample: TelemetrySample, blockedRow2: boolean): TelemetrySample => {
      if (sample.tank_ok === false) {
        return {
          ...sample,
          pump_on: false,
          rows: sample.rows.map((r) => ({ ...r, valve: false, flow_lpm: 0, mode: "idle" })) as TelemetrySample["rows"],
        };
      }
      const nextRows = sample.rows.map((r) => ({ ...r })) as TelemetrySample["rows"];
      const s = sample.soil_pct;
      const avgB = s[0] !== null && s[1] !== null ? (s[0] + s[1]) / 2 : s[0] ?? s[1];
      if (nextRows[1].mode !== "fault_locked" && !blockedRow2 && avgB !== null) {
        if (!nextRows[1].valve && nextRows[1].mode !== "soaking" && avgB < config.low[0]) {
          nextRows[1].valve = true;
          nextRows[1].mode = "auto";
        } else if (nextRows[1].valve && avgB >= config.high[0]) {
          nextRows[1].valve = false;
          nextRows[1].mode = "soaking";
        }
      }

      const avgC = s[2] !== null && s[3] !== null ? (s[2] + s[3]) / 2 : s[2] ?? s[3];
      const boost = sample.vpd_kpa != null && sample.vpd_kpa >= config.vpdHot ? config.vpdThresholdBoost : 0;
      if (nextRows[2].mode !== "fault_locked" && avgC !== null) {
        if (!nextRows[2].valve && nextRows[2].mode !== "soaking" && avgC < config.low[1] + boost) {
          nextRows[2].valve = true;
          nextRows[2].mode = "auto";
        } else if (nextRows[2].valve && avgC >= config.high[1] + boost) {
          nextRows[2].valve = false;
          nextRows[2].mode = "soaking";
        }
      }

      const pumpOn = nextRows.some((r) => r.valve);
      const syncedRows = nextRows.map((r) => ({
        ...r,
        flow_lpm: r.valve && pumpOn && !(r.id === 2 && blockedRow2) ? 1.8 : 0,
      })) as TelemetrySample["rows"];

      return { ...sample, rows: syncedRows, pump_on: pumpOn };
    },
    [config]
  );

  useEffect(() => {
    if (mode !== "demo") return;
    const latest = demoHistory[demoHistory.length - 1];
    const isAutoMode = (latest?.control_mode ?? "manual") === "auto";
    if (!latest || (!isAutoMode && (!latest.pump_on || !latest.rows.some((r) => r.valve)))) return;
    const blockedRow2 = demoAlerts.some((a) => a.type === "ERROR_NO_FLOW");

    const timer = setInterval(() => {
      setDemoHistory((prev) => {
        const last = prev[prev.length - 1];
        if (!last) return prev;
        const base = (last.control_mode ?? "manual") === "auto" ? evaluateDemoAuto(last, blockedRow2) : last;
        if (!base.pump_on && (last.control_mode ?? "manual") !== "auto") return prev;

        const nextRows = base.rows.map((r, idx) => {
          if (!r.valve || !base.pump_on) return { ...r, flow_lpm: 0 };
          if (r.id === 2 && blockedRow2) return { ...r, flow_lpm: 0 };
          const rowLetter = idx === 0 ? "A" : idx === 1 ? "B" : "C";
          const potRates = config.potDripRateLph ?? DEFAULT_CONFIG.potDripRateLph;
          // Tổng lưu lượng của 4 chậu trên hàng này (Lít/giờ)
          const totalRowLph = [1, 2, 3, 4].reduce((sum, p) => sum + (potRates[`${rowLetter}-${p}`] ?? 2), 0);
          const flowRateLpm = Number((totalRowLph / 60).toFixed(2));
          // Cứ mỗi 2.5s tích lũy thêm: totalRowLph (Lít/giờ) * (2.5 giây / 3600 giây)
          const addedL = (totalRowLph * 2.5) / 3600;
          return { ...r, daily_l: Number((r.daily_l + addedL).toFixed(2)), flow_lpm: flowRateLpm };
        }) as TelemetrySample["rows"];

        const nextSoil = [...base.soil_pct] as TelemetrySample["soil_pct"];
        if (nextRows[1].valve && base.pump_on) {
          if (nextSoil[0] !== null) nextSoil[0] = Number(Math.min(85, nextSoil[0] + 1.8).toFixed(1));
          if (nextSoil[1] !== null) nextSoil[1] = Number(Math.min(85, nextSoil[1] + 1.6).toFixed(1));
        }
        if (nextRows[2].valve && base.pump_on) {
          if (nextSoil[2] !== null) nextSoil[2] = Number(Math.min(85, nextSoil[2] + 1.8).toFixed(1));
          if (nextSoil[3] !== null) nextSoil[3] = Number(Math.min(85, nextSoil[3] + 1.6).toFixed(1));
        }

        const stepped: TelemetrySample = {
          ...base,
          id: (Number(last.id) || 0) + 1,
          recorded_at: new Date().toISOString(),
          rows: nextRows,
          soil_pct: nextSoil,
          pump_on: base.pump_on && nextRows.some((r) => r.valve),
        };
        const finalized = (stepped.control_mode ?? "manual") === "auto" ? evaluateDemoAuto(stepped, blockedRow2) : stepped;
        return [...prev.slice(-47), finalized];
      });
    }, 2500);

    return () => clearInterval(timer);
  }, [demoAlerts, demoHistory, evaluateDemoAuto, mode]);

  const visibleLiveAlerts = useMemo(() => {
    const toUtcMs = (ts?: string) => {
      if (!ts) return 0;
      const hasTz = /[zZ]|[+-]\d{2}:\d{2}$/.test(ts);
      return Date.parse(hasTz ? ts : `${ts}Z`) || 0;
    };
    const eventClearedMs = liveEvents
      .filter((e) => e.type === "fault_cleared")
      .reduce((maxMs, e) => Math.max(maxMs, toUtcMs(e.recorded_at)), 0);
    const cutoff = Math.max(localClearedAtMs, eventClearedMs);
    return liveAlerts.filter((a) => !clearedAlertIds.has(a.id) && toUtcMs(a.timestamp) >= cutoff);
  }, [clearedAlertIds, liveAlerts, liveEvents, localClearedAtMs]);

  const activeSample = mode === "demo" ? demoHistory[demoHistory.length - 1] ?? null : liveLatest;
  const activeHistory = mode === "demo" ? demoHistory : liveHistory;
  const activeEvents = mode === "demo" ? demoEvents : liveEvents;
  const activeAlerts = mode === "demo" ? demoAlerts : visibleLiveAlerts;
  const activeCommands = mode === "demo" ? demoCommands : liveCommands;

  // Đếm số lượt tưới xảy ra trong khoảng thời gian người dùng vắng mặt
  const absenceWateringCount = useMemo(() => {
    const sinceMs = lastActiveTimestampRef.current;
    return activeEvents.filter((e) => {
      const isStart = e.type === "auto_start" || e.type === "manual_start";
      if (!isStart) return false;
      const hasTz = /[zZ]|[+-]\d{2}:\d{2}$/.test(e.recorded_at);
      const eventMs = Date.parse(hasTz ? e.recorded_at : `${e.recorded_at}Z`) || 0;
      return eventMs >= sinceMs;
    }).length;
  }, [activeEvents]);

  // Đếm số lượt tưới trong ngày hôm nay (từ 00:00:00 hôm nay)
  const todayWateringCount = useMemo(() => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const startMs = startOfToday.getTime();
    return activeEvents.filter((e) => {
      const isStart = e.type === "auto_start" || e.type === "manual_start";
      if (!isStart) return false;
      const hasTz = /[zZ]|[+-]\d{2}:\d{2}$/.test(e.recorded_at);
      const eventMs = Date.parse(hasTz ? e.recorded_at : `${e.recorded_at}Z`) || 0;
      return eventMs >= startMs;
    }).length;
  }, [activeEvents]);
  const effectiveRole: UserRole = mode === "demo" ? demoRole : auth?.token ? normalizeRole(auth.role) : "guest";
  const canControl = effectiveRole === "admin" || effectiveRole === "user";
  const canConfigStm32 = effectiveRole === "admin";
  const isGuest = effectiveRole === "guest";

  useEffect(() => {
    if ((isGuest && (tab === "logs" || tab === "config")) || (tab === "firmware" && !canConfigStm32)) {
      setTab("overview");
    }
  }, [isGuest, canConfigStm32, tab]);

  const guardControlPermission = (): boolean => {
    if (canControl) return true;
    if (mode === "live" && !auth?.token) {
      setConnectModalOpen(true);
      return false;
    }
    setErrorMsg("Tài khoản bậc Guest chỉ có quyền xem, không thể điều khiển thiết bị.");
    return false;
  };

  const executeCommand = async (action: CommandAction, row?: number, targetMode?: ControlMode) => {
    if (!guardControlPermission()) return;
    if (mode === "demo") {
      const nowIso = new Date().toISOString();
      const latest = demoHistory[demoHistory.length - 1];
      const hasOpenValve = latest?.rows.some((r) => r.valve) ?? false;
      const blockedRow2 = demoAlerts.some((a) => a.type === "ERROR_NO_FLOW");

      setDemoHistory((prev) => {
        const last = prev[prev.length - 1];
        if (!last) return prev;
        if (action === "reset_water") {
          const resetRows = last.rows.map((r) => {
            if (!row || row === 0 || r.id === row) {
              return { ...r, daily_l: 0.0 };
            }
            return r;
          }) as TelemetrySample["rows"];
          return [...prev.slice(-47), { ...last, recorded_at: nowIso, rows: resetRows }];
        }
        if (action === "set_mode" && targetMode) {
          if (targetMode === "manual") {
            const stoppedAutoRows = last.rows.map((r) =>
              r.mode === "auto" ? { ...r, valve: false, flow_lpm: 0, mode: "idle" as const } : r
            ) as TelemetrySample["rows"];
            return [
              ...prev.slice(-47),
              {
                ...last,
                recorded_at: nowIso,
                control_mode: "manual",
                pump_on: false,
                rows: stoppedAutoRows.map((r) => ({ ...r, flow_lpm: 0 })) as TelemetrySample["rows"],
              },
            ];
          }
          const switched = evaluateDemoAuto({ ...last, recorded_at: nowIso, control_mode: "auto" }, blockedRow2);
          return [...prev.slice(-47), switched];
        }

        const toggledRows = last.rows.map((r) => {
          if (action === "estop") {
            return { ...r, valve: false, flow_lpm: 0, mode: "idle" as const };
          }
          if (row && r.id === row) {
            const open = action === "start";
            return { ...r, valve: open, mode: (open ? "manual" : "idle") as "manual" | "idle" };
          }
          return r;
        }) as TelemetrySample["rows"];

        const anyOpen = toggledRows.some((r) => r.valve);
        const nextPumpOn =
          action === "pump_on"
            ? anyOpen
            : action === "pump_off" || action === "estop"
              ? false
              : last.pump_on && anyOpen;

        const nextRows = toggledRows.map((r, idx) => {
          const rowLetter = idx === 0 ? "A" : idx === 1 ? "B" : "C";
          const potRates = config.potDripRateLph ?? DEFAULT_CONFIG.potDripRateLph;
          const totalRowLph = [1, 2, 3, 4].reduce((sum, p) => sum + (potRates[`${rowLetter}-${p}`] ?? 2), 0);
          return {
            ...r,
            flow_lpm: r.valve && nextPumpOn ? Number((totalRowLph / 60).toFixed(2)) : 0,
          };
        }) as TelemetrySample["rows"];

        const next: TelemetrySample = {
          ...last,
          recorded_at: nowIso,
          rows: nextRows,
          pump_on: nextPumpOn,
          control_mode: action === "estop" ? "manual" : last.control_mode,
          rtc_time: action === "sync_rtc" ? new Date().toLocaleTimeString("vi-VN", { hour12: false }) : last.rtc_time,
        };
        return [...prev.slice(-47), next];
      });

      if (action === "clear_fault") {
        setDemoAlerts([]);
      }
      setDemoEvents((prev) => [
        {
          id: Date.now(),
          recorded_at: nowIso,
          row: row ?? 0,
          type:
            action === "start"
              ? "manual_start"
              : action === "pump_on"
                ? "pump_on"
                : action === "pump_off"
                  ? "pump_off"
                  : action === "clear_fault"
                    ? "fault_cleared"
                    : action === "sync_rtc"
                      ? "sync_rtc"
                      : action === "reset_water"
                        ? "reset_water"
                        : action === "set_mode"
                          ? targetMode === "auto"
                            ? "mode_auto"
                            : "mode_manual"
                          : "manual_stop",
          liters: action === "reset_water" ? 0 : null,
          reason: action === "estop" ? "Dừng khẩn cấp qua Webapp (Demo)" : action === "reset_water" ? "Đặt lại lượng nước (Demo)" : undefined,
          performer_name: auth?.username || (demoRole === "admin" ? "Admin Demo" : "Operator Demo"),
        },
        ...prev,
      ]);
      setDemoCommands((prev) => [
        {
          id: Date.now(),
          device_id: deviceId,
          action: action === "set_mode" && targetMode ? `mode_${targetMode}` : action,
          row: row ?? null,
          status: "acked",
          created_at: nowIso,
          performer_name: auth?.username || (demoRole === "admin" ? "Admin Demo" : "Operator Demo"),
        },
        ...prev.slice(0, 19),
      ]);
      if (action === "set_mode" && targetMode) {
        setNotice(
          targetMode === "auto"
            ? "[Demo] Đã bật chế độ AUTO — hệ thống tự đóng/mở van & bơm theo độ ẩm/VPD."
            : "[Demo] Đã chuyển sang chế độ THỦ CÔNG — mở van trước rồi bấm Bơm."
        );
      } else if (action === "reset_water") {
        setNotice(`[Demo] Đã đặt lại lượng nước ${row ? formatRowName(row) : "tất cả 3 hàng"} về 0 Lít.`);
      } else if (action === "pump_on" && !hasOpenValve) {
        setNotice("[Demo] Hãy mở ít nhất 1 van trước khi bật bơm.");
      } else if (action === "pump_on") {
        setNotice("[Demo] Đã bật bơm 12V — nước đang chảy qua các van đang mở.");
      } else if (action === "pump_off") {
        setNotice("[Demo] Đã tắt bơm 12V (các van đang mở vẫn giữ nguyên).");
      } else if (action === "sync_rtc") {
        setNotice("[Demo] Đã đồng bộ giờ đồng hồ DS3231.");
      } else if (action === "start" && row) {
        setNotice(
          latest?.pump_on
            ? `[Demo] Đã mở van ${formatRowName(row)} (bơm đang chạy sẽ cấp nước qua nhánh mới).`
            : `[Demo] Đã mở van ${formatRowName(row)}. Bấm nút Bơm (Bơm & Phao bồn / biểu tượng Bơm) để bật bơm.`
        );
      } else {
        setNotice(`[Demo] Đã thực thi lệnh ${action.toUpperCase()}${row ? ` cho ${formatRowName(row)}` : ""}.`);
      }
      return;
    }

    if (!auth?.token) {
      setConnectModalOpen(true);
      return;
    }

    setBusy(true);
    try {
      await api.sendCommand(deviceId, action, row, targetMode);
      if (action === "clear_fault") {
        setLocalClearedAtMs(Date.now());
        setClearedAlertIds((ids) => {
          const next = new Set(ids);
          liveAlerts.forEach((a) => next.add(a.id));
          return next;
        });
      }
      if (action === "reset_water") {
        setLiveLatest((prev) => {
          if (!prev) return prev;
          const resetRows = prev.rows.map((r) => {
            if (!row || row === 0 || r.id === row) {
              return { ...r, daily_l: 0.0 };
            }
            return r;
          }) as TelemetrySample["rows"];
          return { ...prev, rows: resetRows };
        });
      }
      setNotice(
        action === "reset_water"
          ? `Đã gửi lệnh đặt lại (reset) lượng nước ${row ? formatRowName(row) : "tất cả 3 hàng"} về 0 Lít.`
          : action === "set_mode" && targetMode
            ? targetMode === "auto"
              ? "Đã gửi lệnh chuyển sang chế độ AUTO (STM32 tự động van & bơm)."
              : "Đã gửi lệnh chuyển sang chế độ THỦ CÔNG (mở van trước → bấm bật bơm)."
            : action === "start" && row
              ? activeSample?.pump_on
                ? `Đã gửi lệnh MỞ VAN ${formatRowName(row)} tới Backend → MQTT STM32.`
                : `Đã gửi lệnh MỞ VAN ${formatRowName(row)}. Bấm Bơm (Bơm & Phao bồn / biểu tượng Bơm) để bật bơm nước.`
              : action === "sync_rtc"
                ? "Đã gửi lệnh đồng bộ giờ DS3231 tới Backend → MQTT STM32."
                : `Đã gửi lệnh ${action.toUpperCase()}${row ? ` (${formatRowName(row)})` : ""} tới Backend → MQTT STM32.`
      );
      setTimeout(refreshLive, 450);
      setTimeout(refreshLive, 1500);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gửi lệnh thất bại");
    } finally {
      setBusy(false);
    }
  };

  const handleChangeControlMode = (nextMode: ControlMode) => {
    if (!guardControlPermission()) return;
    executeCommand("set_mode", undefined, nextMode);
  };

  const handleRowPrompt = (action: "start" | "stop", row: 1 | 2 | 3) => {
    if (!guardControlPermission()) return;
    if ((activeSample?.control_mode ?? "manual") === "auto") {
      setNotice("Hệ thống đang ở chế độ AUTO. Hãy bấm THỦ CÔNG trên sơ đồ nếu muốn đóng/mở van bằng tay.");
      return;
    }
    if (action === "start" && activeSample?.tank_ok === false) {
      setErrorMsg("Cảnh báo an toàn: Bồn nước đang cạn, không thể mở van & chạy bơm!");
      return;
    }
    if (action === "start" && mode === "live" && activeSample?.tank_ok === null) {
      setNotice("Đang chờ bản tin đầu tiên từ STM32 trước khi mở van.");
      return;
    }
    if (mode === "demo") {
      executeCommand(action, row);
      return;
    }
    if (!auth?.token) {
      setConnectModalOpen(true);
      return;
    }
    if (!confirmControl) {
      executeCommand(action, row);
      return;
    }
    const rowLabel = formatRowName(row);
    setConfirmState({
      open: true,
      action,
      row,
      title: action === "start" ? `Xác nhận mở van ${rowLabel}` : `Xác nhận đóng van ${rowLabel}`,
      description:
        action === "start"
          ? `Lệnh mở van ${rowLabel} sẽ gửi qua 4G tới STM32 (chỉ mở van, không tự bật bơm — sau khi van mở hãy bấm nút Bơm để bắt đầu đẩy nước).`
          : `Van ${rowLabel} sẽ đóng lại.${activeSample?.pump_on ? " Bơm tự ngắt nếu đây là van cuối cùng đang mở." : ""}`,
    });
  };

  const handleTogglePump = () => {
    if (!guardControlPermission()) return;
    if ((activeSample?.control_mode ?? "manual") === "auto") {
      setNotice("Hệ thống đang ở chế độ AUTO (bơm tự chạy đồng bộ theo van). Chuyển sang THỦ CÔNG để bật/tắt bơm riêng.");
      return;
    }
    const isRunning = activeSample?.pump_on ?? false;
    const anyValveOpen = activeSample?.rows.some((r) => r.valve) ?? false;
    const nextAction: CommandAction = isRunning ? "pump_off" : "pump_on";

    if (nextAction === "pump_on" && activeSample?.tank_ok === false) {
      setErrorMsg("Cảnh báo an toàn: Bồn nước đang cạn, không thể bật bơm 12V!");
      return;
    }
    if (nextAction === "pump_on" && mode === "live" && activeSample?.tank_ok === null) {
      setNotice("Đang chờ bản tin đầu tiên từ STM32 trước khi điều khiển bơm.");
      return;
    }
    if (nextAction === "pump_on" && !anyValveOpen) {
      const msg = "Không thể bật bơm khi cả 3 van đang đóng! Hãy mở ít nhất 1 van (Hàng A, B hoặc C) trước khi bật bơm.";
      if (mode === "live") setErrorMsg(msg);
      else setNotice(msg);
      return;
    }
    if (mode === "demo") {
      executeCommand(nextAction);
      return;
    }
    if (!auth?.token) {
      setConnectModalOpen(true);
      return;
    }
    if (!confirmControl) {
      executeCommand(nextAction);
      return;
    }
    setConfirmState({
      open: true,
      action: nextAction,
      danger: isRunning,
      title: isRunning ? "Xác nhận TẮT bơm 12V" : "Xác nhận BẬT bơm 12V",
      description: isRunning
        ? "Lệnh tắt bơm sẽ gửi qua mạng 4G tới STM32 (chỉ tắt bơm, các van đang mở vẫn giữ nguyên)."
        : "Đã có van đang mở. Lệnh bật bơm 12V sẽ gửi qua mạng 4G tới STM32 để bắt đầu bơm nước.",
    });
  };

  const handleEstopPrompt = () => {
    setConfirmState({
      open: true,
      action: "estop",
      danger: true,
      title: "DỪNG KHẨN CẤP QUA 4G (E-STOP)",
      description:
        "Hệ thống sẽ gửi lệnh đóng toàn bộ 3 van và ngắt bơm 12V qua MQTT.\n\nLƯU Ý AN TOÀN: Lệnh qua 4G có độ trễ vài giây. Nếu xảy ra chập điện 220V hoặc vỡ ống tại vườn, hãy ngắt Aptomat vật lý trong tủ IP65 ngay lập tức!",
    });
  };

  const handleResetWaterPrompt = (targetRow?: number) => {
    if (!guardControlPermission()) return;
    const rowName = targetRow && targetRow >= 1 && targetRow <= 3 ? `Hàng ${targetRow === 1 ? "A" : targetRow === 2 ? "B" : "C"}` : "tất cả 3 hàng (A, B, C)";
    if (!confirmControl) {
      executeCommand("reset_water", targetRow);
      return;
    }
    setConfirmState({
      open: true,
      action: "reset_water",
      row: targetRow,
      danger: true,
      title: `Đặt lại lượng nước (${rowName})`,
      description: `Bạn có chắc chắn muốn đặt lại (reset) bộ đếm lượng nước của ${rowName} về 0.00 Lít không?\n\nSố lít nước tích lũy hôm nay sẽ được tính lại từ đầu.`,
    });
  };

  const handleSaveConfig = async () => {
    if (!canConfigStm32) {
      if (mode === "live" && !auth?.token) {
        setConnectModalOpen(true);
      } else {
        setErrorMsg("Chỉ tài khoản bậc Admin mới có quyền chỉnh sửa và gửi thông số STM32.");
      }
      return;
    }
    const invalidSchedule = scheduleError(config);
    if (invalidSchedule) {
      setErrorMsg(invalidSchedule);
      return;
    }
    if (mode === "demo") {
      setNotice("[Demo] Đã lưu bộ thông số mới cục bộ.");
      return;
    }
    if (!auth?.token) {
      setConnectModalOpen(true);
      return;
    }
    setBusy(true);
    const configVersion = configVersionRef.current;
    configSavingRef.current = true;
    try {
      const result = await api.saveConfig(deviceId, config);
      if (configVersion === configVersionRef.current) configDirtyRef.current = false;
      configVersionRef.current += 1;
      setNotice(result.mqtt_published
        ? "Đã lưu cấu hình trên máy chủ và gửi qua MQTT. Cần kiểm tra thiết bị đã nhận và áp dụng thông số mới."
        : "Đã lưu cấu hình trên máy chủ; chưa gửi được MQTT xuống thiết bị. Hãy kiểm tra kết nối và gửi lại.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Lưu thông số thất bại");
    } finally {
      configSavingRef.current = false;
      setBusy(false);
    }
  };

  const handleUpdatePotRate = async (potCode: string, rateLph: number): Promise<void> => {
    if (!canConfigStm32) throw new Error("Cần quyền Admin để lưu lưu lượng từng vòi.");
    if (!Number.isFinite(rateLph) || rateLph < 0.1 || rateLph > 20) {
      throw new Error("Nhập lưu lượng từ 0.1 đến 20 L/h.");
    }
    if (mode === "demo") {
      setConfig((prev) => ({ ...prev, potDripRateLph: { ...prev.potDripRateLph, [potCode]: rateLph } }));
      setNotice(`[Demo] Đã đổi lưu lượng vòi ${potCode}: ${rateLph} L/h.`);
      return;
    }
    configSavingRef.current = true;
    configVersionRef.current += 1;
    try {
      // Read the saved configuration so this shortcut only changes the selected nozzle.
      const saved = await api.getConfig(deviceId);
      if (!saved) throw new Error("Chưa đọc được cấu hình đã lưu. Hãy tải lại và thử lại.");
      const nextConfig = {
        ...DEFAULT_CONFIG, ...saved,
        potDripRateLph: { ...DEFAULT_CONFIG.potDripRateLph, ...saved.potDripRateLph, [potCode]: rateLph },
      };
      const result = await api.saveConfig(deviceId, nextConfig);
      setConfigState((prev) => ({ ...prev, potDripRateLph: { ...prev.potDripRateLph, [potCode]: rateLph } }));
      configVersionRef.current += 1;
      setNotice(result.mqtt_published
        ? `Đã lưu vòi ${potCode}: ${rateLph} L/h trên máy chủ và gửi MQTT; chưa xác nhận STM32 đã áp dụng.`
        : `Đã lưu vòi ${potCode}: ${rateLph} L/h trên máy chủ; chưa gửi được MQTT. Hãy vào Cài đặt và gửi lại.`);
    } finally {
      configSavingRef.current = false;
    }
  };

  const handleBackendLogin = async (nextUrl: string, username: string, password: string) => {
    setAuthError("");
    setBusy(true);
    try {
      const cleanUrl = nextUrl.trim().replace(/\/+$/, "");
      const tempApi = new BackendApi(cleanUrl);
      const session = await tempApi.login(username, password);
      localStorage.setItem(STORAGE_KEYS.url, cleanUrl);
      localStorage.setItem(STORAGE_KEYS.auth, JSON.stringify(session));
      setApiUrl(cleanUrl);
      setAuth(session);
      setMode("live");
      setConnectModalOpen(false);
      setNotice(
        `Đã đăng nhập ${session.username} (${ROLE_META[session.role].shortLabel}) và chuyển sang chế độ Live.`
      );
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Đăng nhập thất bại");
    } finally {
      setBusy(false);
    }
  };

  const handleBackendRegister = async (
    nextUrl: string,
    username: string,
    name: string,
    password: string
  ): Promise<boolean> => {
    setAuthError("");
    setBusy(true);
    try {
      const cleanUrl = nextUrl.trim().replace(/\/+$/, "");
      const tempApi = new BackendApi(cleanUrl);
      await tempApi.register(username, name, password);
      localStorage.setItem(STORAGE_KEYS.url, cleanUrl);
      setApiUrl(cleanUrl);
      setNotice(`Đã đăng ký tài khoản Guest (${username}).`);
      return true;
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Đăng ký tài khoản thất bại");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = () => {
    authTokenRef.current = "";
    localStorage.removeItem(STORAGE_KEYS.auth);
    setAuth(null);
    setLiveMqttMessages([]);
    setNotice("Đã đăng xuất khỏi phiên điều khiển Backend.");
  };

  const navItems = useMemo(() => {
    const items: { id: TabId; label: string; icon: React.ReactNode }[] = [
      { id: "overview", label: t("tabOverview"), icon: <Activity className="w-4 h-4" /> },
    ];
    if (!isGuest) {
      items.push({ id: "logs", label: t("tabLogs"), icon: <ClipboardList className="w-4 h-4" /> });
      items.push({ id: "config", label: t("tabConfig"), icon: <Sliders className="w-4 h-4" /> });
    }
    items.push({ id: "guide", label: t("tabGuide"), icon: <BookOpen className="w-4 h-4" /> });
    if (canConfigStm32) {
      items.push({ id: "firmware", label: t("tabFirmware"), icon: <Cpu className="w-4 h-4 shrink-0" /> });
    }
    return items;
  }, [isGuest, canConfigStm32, t]);

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#f5f7f4] dark:bg-slate-950 text-slate-800 dark:text-slate-100 transition-colors">
      {/* Sidebar trái */}
      <aside className="hidden md:flex md:sticky md:top-0 md:h-screen md:overflow-y-auto overscroll-contain w-full md:w-60 bg-[#132a22] text-emerald-50 flex-col shrink-0">
        <div className="px-5 py-4 flex items-center gap-3 border-b border-emerald-900/70 shrink-0">
          <div className="w-9 h-9 rounded-xl bg-emerald-400/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300 shrink-0">
            <Sprout className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xl font-extrabold tracking-tight text-white leading-snug">{t("appName")}</div>
            <div className="mt-0.5 text-xs font-medium leading-snug text-emerald-100/75">{t("appSubtitle")}</div>
          </div>
        </div>

        <nav className="p-3 flex md:flex-col gap-1.5 overflow-x-auto md:overflow-visible shrink-0">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              aria-current={tab === item.id ? "page" : undefined}
              className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                tab === item.id ? "bg-emerald-700/80 text-white" : "text-emerald-100/70 hover:bg-emerald-900/60 hover:text-white"
              }`}
            >
              {item.icon}
              <span className={item.id === "firmware" ? "text-left md:whitespace-normal" : undefined}>{item.label}</span>
              {item.id === "logs" && activeAlerts.length > 0 && (
                <span className="ml-auto px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px]">
                  {activeAlerts.length}
                </span>
              )}
            </button>
          ))}
        </nav>

        {/* Chuyển chế độ Live / Demo trong Sidebar (đưa ra khỏi thanh công cụ chính) */}
        <div className="p-3 mx-3 my-1 rounded-xl bg-emerald-950/70 border border-emerald-800/60 shrink-0">
          <div className="text-[10px] font-bold text-emerald-300/80 uppercase tracking-wider mb-1.5 flex items-center justify-between">
            <span>{mode === "live" ? t("modeLive") : t("modeDemo")}</span>
            <span
              className={`w-2 h-2 rounded-full ${
                mode === "live" ? "bg-emerald-400 animate-pulse" : "bg-amber-400 animate-pulse"
              }`}
            />
          </div>
          <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-emerald-900/60 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setMode("live")}
              className={`py-1 rounded-md text-[11px] transition-all cursor-pointer ${
                mode === "live" ? "bg-emerald-600 text-white font-bold shadow-xs" : "text-emerald-200/70 hover:text-white"
              }`}
            >
              Live
            </button>
            <button
              type="button"
              onClick={() => setMode("demo")}
              className={`py-1 rounded-md text-[11px] transition-all cursor-pointer ${
                mode === "demo" ? "bg-amber-500 text-slate-950 font-bold shadow-xs" : "text-emerald-200/70 hover:text-white"
              }`}
            >
              Demo
            </button>
          </div>
        </div>

        {/* Ô tóm tắt Thời gian & Thời tiết khu vực luôn thấy trên Sidebar (Desktop) */}
        <div className="hidden md:block px-3 pb-3 mt-1 shrink-0">
          <button
            type="button"
            onClick={scrollToWeatherCard}
            className="w-full text-left rounded-xl bg-emerald-950/60 hover:bg-emerald-900/70 border border-emerald-800/70 p-3 space-y-2 transition-colors cursor-pointer"
            title="Bấm để xem dự báo thời tiết 4 ngày và cài đặt khu vực"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-emerald-300/80">
                <Clock className="w-3 h-3" /> Thời gian thực
              </span>
              <span className="text-[11px] font-semibold text-emerald-200/80 tabular-nums">
                {formatDateShortVi(nowTickMs)}
              </span>
            </div>
            <div className="text-xl font-extrabold text-white tabular-nums tracking-tight leading-none">
              {formatClockHms(nowTickMs)}
            </div>

            <div className="pt-2 border-t border-emerald-800/70 flex items-center justify-between gap-2">
              {weatherData ? (
                <>
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-white truncate">
                      {weatherData.current.temperature.toFixed(1)}°C •{" "}
                      {describeWmoWeather(weatherData.current.weatherCode, weatherData.current.isDay).label}
                    </div>
                    <div className="text-[10px] text-emerald-300/80 inline-flex items-center gap-1 truncate max-w-full">
                      <MapPin className="w-2.5 h-2.5 shrink-0" />
                      <span className="truncate">{weatherLocation.name}</span>
                    </div>
                  </div>
                  <WeatherGlyph
                    kind={describeWmoWeather(weatherData.current.weatherCode, weatherData.current.isDay).kind}
                    isDay={weatherData.current.isDay}
                    className="w-5 h-5 shrink-0"
                  />
                </>
              ) : (
                <div className="text-[10px] text-emerald-200/75 truncate">
                  {weatherLoading ? t("weatherUpdating") : weatherError || t("weatherForecast")}
                </div>
              )}
            </div>
          </button>
        </div>

        <div className="hidden md:block mt-auto p-4 border-t border-emerald-900/70 text-[11px] text-emerald-200/75 space-y-1.5 shrink-0">
          <div className="flex items-center justify-between">
            <span>{t("powerSupply")}</span>
            <span className="font-semibold text-white">220V → 12V / 5V</span>
          </div>
          <div className="flex items-center justify-between">
            <span>{t("network")}</span>
            <span className="font-semibold text-white">SIM 4G (MQTT)</span>
          </div>
          <div className="flex items-center justify-between">
            <span>{t("offlineStorage")}</span>
            <span className="font-semibold text-emerald-300">Flash + DS3231</span>
          </div>
        </div>
      </aside>

      {/* Nội dung chính */}
      <div className="flex-1 min-w-0 flex flex-col">
        <MobileNavigation
          navItems={navItems} tab={tab} onTab={setTab}
          mode={mode} onMode={setMode} devices={devices} deviceId={deviceId}
          onDevice={(id) => { userPickedDeviceRef.current = true; setDeviceId(id); }}
          status={deviceStatus} signal={activeSample?.rssi_dbm}
          account={mode === "live" ? auth?.username : undefined}
          onAccount={() => setConnectModalOpen(true)} onLogout={handleLogout}
          onEstop={handleEstopPrompt} canStop={canControl} busy={busy}
          alertCount={activeAlerts.length} onRefresh={refreshLive}
          onSummary={() => setSummaryOpen(true)} onWeather={scrollToWeatherCard}
          theme={theme} onTheme={toggleTheme} lang={lang} onLanguage={toggleLang}
        />
        {/* Header / Toolbar gọn gàng, chia 2 nhóm rõ ràng */}
        <header className="hidden md:flex md:sticky md:top-0 md:z-30 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-2.5 flex-wrap items-center justify-between gap-3 shadow-xs transition-colors">
          {/* Nhóm trái: Thiết bị trạm & Trạng thái kết nối */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Chọn thiết bị trạm */}
            <div className="relative">
              <select
                value={deviceId}
                onChange={(e) => {
                  userPickedDeviceRef.current = true;
                  setDeviceId(e.target.value);
                }}
                className="appearance-none pl-3 pr-8 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-extrabold text-slate-800 dark:text-slate-100 shadow-xs focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
              >
                {devices.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name || d.id}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            </div>

            {/* Trạng thái kết nối & sóng */}
            {mode === "live" ? (
              <div className="flex items-center gap-2 text-xs font-semibold">
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border transition-colors ${
                    deviceStatus === "online"
                      ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                      : deviceStatus === "offline"
                        ? "bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      deviceStatus === "online"
                        ? "bg-emerald-500 animate-pulse"
                        : deviceStatus === "offline"
                          ? "bg-rose-500"
                          : "bg-slate-400"
                    }`}
                  />
                  {deviceStatus === "online" ? t("connected") : deviceStatus === "offline" ? t("disconnected") : t("connecting")}
                </span>

                {deviceStatus === "online" && (
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                      activeSample?.rssi_dbm != null
                        ? activeSample.rssi_dbm >= -70
                          ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                          : activeSample.rssi_dbm >= -85
                            ? "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800"
                            : "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800"
                        : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                    }`}
                    title={activeSample?.rssi_dbm != null ? `RSSI: ${activeSample.rssi_dbm} dBm` : ""}
                  >
                    <Wifi className="w-3.5 h-3.5" />
                    {activeSample?.rssi_dbm != null
                      ? activeSample.rssi_dbm >= -70
                        ? t("signalStrong")
                        : activeSample.rssi_dbm >= -85
                          ? t("signalMedium")
                          : t("signalWeak")
                      : t("signalGood")}
                  </span>
                )}
              </div>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                {t("modeDemo")}
              </span>
            )}
          </div>

          {/* Nhóm phải: Tóm tắt, Làm mới, Theme, Ngôn ngữ, Tài khoản, E-STOP */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={scrollToWeatherCard}
              className="md:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold tabular-nums"
              title="Xem đồng hồ & dự báo thời tiết khu vực"
            >
              <Clock className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
              <span>{formatClockHms(nowTickMs)}</span>
              {weatherData && (
                <span className="text-sky-700">• {weatherData.current.temperature.toFixed(0)}°C</span>
              )}
            </button>

            {/* Nút Tóm tắt nhanh */}
            <button
              type="button"
              onClick={() => setSummaryOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-bold transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t("quickSummary")}</span>
            </button>

            {/* Nút Làm mới khi ở Live */}
            {mode === "live" && (
              <button
                type="button"
                onClick={refreshLive}
                disabled={busy}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                title={t("refresh")}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${busy ? "animate-spin" : ""}`} />
                <span className="hidden sm:inline">{t("refresh")}</span>
              </button>
            )}

            {/* Nút Đổi Theme Sáng / Tối */}
            <button
              type="button"
              onClick={toggleTheme}
              className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
              title={theme === "light" ? t("themeDark") : t("themeLight")}
            >
              {theme === "light" ? (
                <Moon className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
              ) : (
                <Sun className="w-3.5 h-3.5 text-amber-400" />
              )}
              <span className="hidden sm:inline">{theme === "light" ? "Tối" : "Sáng"}</span>
            </button>

            {/* Nút Đổi Ngôn ngữ VI / EN */}
            <button
              type="button"
              onClick={toggleLang}
              className="px-2 sm:px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
              title={lang === "vi" ? "Switch to English" : "Chuyển sang Tiếng Việt"}
            >
              <Languages className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>{lang === "vi" ? "VI" : "EN"}</span>
            </button>

            {/* Đăng nhập / Tài khoản */}
            {mode === "live" && (
              auth ? (
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setConnectModalOpen(true)}
                    title={ROLE_META[effectiveRole].description}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold border border-slate-300 dark:border-slate-700 shadow-xs cursor-pointer"
                  >
                    <Settings className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                    <span className="max-w-[70px] truncate">{auth.username}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-md border text-[10px] font-extrabold ${ROLE_META[effectiveRole].badgeCls}`}
                    >
                      {ROLE_META[effectiveRole].shortLabel}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="p-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                    title={t("logout")}
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConnectModalOpen(true)}
                  title={ROLE_META.guest.description}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 dark:bg-slate-700 hover:bg-slate-900 text-white text-xs font-bold shadow-xs cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{t("login")}</span>
                  <span className="px-1.5 py-0.5 rounded-md bg-slate-700 text-slate-200 text-[10px]">Guest</span>
                </button>
              )
            )}

            {/* Nút Dừng khẩn cấp E-STOP */}
            <button
              type="button"
              disabled={!canControl || busy}
              onClick={handleEstopPrompt}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold shadow-xs disabled:opacity-40 cursor-pointer"
            >
              <AlertOctagon className="w-3.5 h-3.5" />
              <span className="hidden md:inline">{t("estop")}</span>
              <span className="md:hidden">E-STOP</span>
            </button>
          </div>
        </header>

        {/* Banner cảnh báo trực quan khi đang bật chế độ Demo (kèm nút quay về Live) */}
        {mode === "demo" && (
          <div className="bg-amber-500/15 dark:bg-amber-950/50 border-b border-amber-300 dark:border-amber-700 px-4 sm:px-6 py-2 text-xs flex flex-wrap items-center justify-between gap-2.5 text-amber-900 dark:text-amber-200 font-medium">
            <div className="inline-flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
              <span>{t("demoBanner")}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-amber-800 dark:text-amber-300">{t("demoRole")}:</span>
              <select
                value={demoRole}
                onChange={(e) => {
                  const next = e.target.value as UserRole;
                  setDemoRole(next);
                  setNotice(`[Demo] Đang mô phỏng quyền tài khoản bậc ${ROLE_META[next].label}.`);
                }}
                className={`px-2 py-1 rounded-lg border text-xs font-bold bg-white dark:bg-slate-800 ${ROLE_META[demoRole].badgeCls}`}
              >
                <option value="admin">Demo: Admin</option>
                <option value="user">Demo: User</option>
                <option value="guest">Demo: Guest</option>
              </select>
              <button
                type="button"
                onClick={() => setMode("live")}
                className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-xs cursor-pointer"
              >
                {t("backToLive")}
              </button>
            </div>
          </div>
        )}

        <main ref={mainContentRef} className="hmi-main flex-1 p-3 sm:p-6 max-w-7xl w-full mx-auto space-y-4">
          {tab === "overview" && (
            <OverviewTab
              mode={mode}
              sample={activeSample}
              history={activeHistory}
              config={config}
              canControl={canControl}
              busy={busy}
              nowMs={nowTickMs}
              weather={weatherData}
              weatherLocation={weatherLocation}
              weatherLoading={weatherLoading}
              weatherError={weatherError}
              onRefreshWeather={() => refreshWeather(weatherLocation)}
              onSelectWeatherLocation={(loc) => setWeatherLocation(loc)}
              onSearchWeatherLocations={(q) => searchWeatherLocations(q)}
              onUseGpsWeather={handleUseGpsWeather}
              onSyncRtc={() => executeCommand("sync_rtc")}
              onRowAction={handleRowPrompt}
              onResetWater={SHOW_WATER_RESET_BUTTONS ? handleResetWaterPrompt : undefined}
              onTogglePump={handleTogglePump}
              onChangeControlMode={handleChangeControlMode}
              onSelectSensor={setSelectedSensor}
              onOpenChart={handleOpenChart}
              onExportCsv={() => setCsvModalOpen(true)}
              onDemoDrySoil={() => {
                setDemoHistory((prev) => {
                  const last = prev[prev.length - 1];
                  if (!last) return prev;
                  const nextRows = last.rows.map((r) => ({
                    ...r,
                    mode: r.mode === "soaking" ? "idle" : r.mode,
                  })) as TelemetrySample["rows"];
                  return [
                    ...prev.slice(-47),
                    { ...last, recorded_at: new Date().toISOString(), soil_pct: [29.5, 31.0, 32.0, 33.0], rows: nextRows },
                  ];
                });
                setNotice("[Demo] Đã hạ độ ẩm đất xuống ~30% — chuyển sang AUTO để xem tự động tưới.");
              }}
              onDemoToggleTank={() => {
                setDemoHistory((prev) => {
                  const last = prev[prev.length - 1];
                  if (!last) return prev;
                  const nextTank = last.tank_ok === false;
                  const nextRows = nextTank
                    ? last.rows
                    : (last.rows.map((r) => ({ ...r, valve: false, flow_lpm: 0 })) as TelemetrySample["rows"]);
                  return [
                    ...prev.slice(-47),
                    { ...last, recorded_at: new Date().toISOString(), tank_ok: nextTank, pump_on: false, rows: nextRows },
                  ];
                });
                setNotice("[Demo] Đã đổi trạng thái phao bồn nước.");
              }}
              onDemoHotWeather={() => {
                const temp = 35.4;
                const rh = 48;
                setDemoHistory((prev) => {
                  const last = prev[prev.length - 1];
                  if (!last) return prev;
                  return [
                    ...prev.slice(-47),
                    {
                      ...last,
                      recorded_at: new Date().toISOString(),
                      temp_c: temp,
                      rh_pct: rh,
                      vpd_kpa: calcVpdKpa(temp, rh),
                    },
                  ];
                });
                setNotice("[Demo] Giả lập thời tiết nóng khô (35.4°C, 48% RH) -> VPD tăng cao.");
              }}
              onDemoSimulateFault={(faultType) => {
                const nowIso = new Date().toISOString();
                setDemoHistory((prev) => {
                  const last = prev[prev.length - 1];
                  if (!last) return prev;
                  const nextRows = last.rows.map((r) =>
                    r.id === 2 ? { ...r, valve: true, flow_lpm: 0 } : r
                  ) as TelemetrySample["rows"];
                  return [...prev.slice(-47), { ...last, recorded_at: nowIso, pump_on: true, rows: nextRows }];
                });
                setDemoAlerts((prev) => [
                  {
                    id: Date.now(),
                    device_id: deviceId,
                    type: faultType,
                    message: "Hàng B đang mở van nhưng YF-S201 không ghi nhận lưu lượng nước.",
                    timestamp: nowIso,
                  },
                  ...prev,
                ]);
                setDemoEvents((prev) => [
                  { id: Date.now(), recorded_at: nowIso, row: 2, type: faultType, liters: 0, reason: "Không có xung YF-S201" },
                  ...prev,
                ]);
              }}
            />
          )}

          {tab === "logs" && !isGuest && (
            <LogsTab
              events={activeEvents}
              mqttMessages={mode === "live" && effectiveRole === "admin" ? liveMqttMessages : []}
              showMqttMessages={mode === "live" && effectiveRole === "admin"}
              alerts={activeAlerts}
              commands={activeCommands}
              userHistory={mode === "live" ? liveUserHistory : demoUserHistory}
              canControl={canControl}
              busy={busy}
              onClearFault={() => executeCommand("clear_fault")}
            />
          )}

          {tab === "config" && !isGuest && (
            <ConfigTab
              api={api}
              config={config}
              sample={activeSample}
              confirmControl={confirmControl}
              rtcTime={activeSample?.rtc_time ?? null}
              canControl={canControl}
              canConfigStm32={canConfigStm32}
              effectiveRole={effectiveRole}
              isLive={mode === "live"}
              currentUsername={auth?.username ?? null}
              busy={busy}
              wsConnected={wsConnected}
              rssiDbm={activeSample?.rssi_dbm ?? null}
              lastSeenText={(() => {
                const tsRaw = activeSample?.received_at || activeSample?.recorded_at;
                if (!tsRaw) return null;
                const hasTz = /[zZ]|[+-]\d{2}:\d{2}$/.test(tsRaw);
                const ms = Date.parse(hasTz ? tsRaw : `${tsRaw}Z`);
                if (ms > 0) {
                  const sec = Math.max(0, Math.floor((nowTickMs - ms) / 1000));
                  return sec < 60 ? `${sec} giây trước` : `${Math.floor(sec / 60)} phút trước`;
                }
                return null;
              })()}
              deviceId={deviceId}
              deviceStatus={deviceStatus}
              deviceName={devices.find((device) => device.id === deviceId)?.name ?? deviceId}
              devices={devices}
              onSelectDevice={(id) => {
                userPickedDeviceRef.current = true;
                setDeviceId(id);
              }}
              onSaveDeviceName={async (name) => {
                const updated = await api.updateDeviceName(deviceId, name);
                setDevices((current) => current.map((device) => device.id === updated.id ? { ...device, name: updated.name } : device));
                setNotice(`Đã lưu tên thiết bị: ${updated.name}`);
              }}
              onUpdateDeviceName={async (targetId, name) => {
                const updated = await api.updateDeviceName(targetId, name);
                setDevices((current) => current.map((device) => device.id === updated.id ? { ...device, name: updated.name } : device));
                setNotice(`Đã đổi tên thiết bị: ${updated.name}`);
              }}
              onDeleteDevice={async (targetId) => {
                await api.deleteDevice(targetId);
                setDevices((current) => current.filter((device) => device.id !== targetId));
                setNotice(`Đã xóa thiết bị ID: ${targetId}`);
              }}
              onChangeConfirmControl={setConfirmControl}
              onChange={setConfig}
              onSave={handleSaveConfig}
              onSyncRtc={() => executeCommand("sync_rtc")}
              onFetchUsers={() => api.getUsers()}
              onCreateUser={(payload) => api.createUser(payload)}
              onUpdateUser={(id, payload) => api.updateUser(id, payload)}
              onDeleteUser={(id) => api.deleteUser(id)}
              onNotify={(msg) => setNotice(msg)}
              onOpenCsvExport={() => setCsvModalOpen(true)}
              apiUrl={apiUrl}
            />
          )}

          {tab === "guide" && (
            <Suspense fallback={<p role="status" className="p-5 text-sm text-slate-500">{t("tabGuide")}…</p>}>
              <GuideTab />
            </Suspense>
          )}

          {tab === "firmware" && canConfigStm32 && (
            <FirmwarePanel
              key={`${apiUrl}-${deviceId}-${mode}-${effectiveRole}-${auth?.username}`}
              api={api}
              deviceId={deviceId}
              isLive={mode === "live"}
              isAdmin={canConfigStm32}
            />
          )}

          {(tab === "logs" || tab === "config") && isGuest && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 flex items-center justify-center text-amber-600 dark:text-amber-400 mx-auto">
                <Lock className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                Chỉ dành cho tài khoản Vận hành &amp; Quản trị
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Tài khoản Khách (Guest) chỉ có quyền xem Màn hình giám sát. Vui lòng đăng nhập tài khoản có quyền để xem trang này.
              </p>
              <button
                type="button"
                onClick={() => setTab("overview")}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-all shadow-xs cursor-pointer"
              >
                Về màn hình giám sát
              </button>
            </div>
          )}
        </main>
      </div>

      <QuickSummaryModal
        open={summaryOpen}
        mode={mode}
        deviceId={deviceId}
        deviceStatus={deviceStatus}
        sample={activeSample}
        alerts={activeAlerts}
        config={config}
        absenceText={absenceDurationText}
        wateringCount={absenceWateringCount}
        todayWateringCount={todayWateringCount}
        onClose={() => {
          setSummaryOpen(false);
          try {
            localStorage.setItem(STORAGE_KEYS.lastActiveTime, Date.now().toString());
          } catch {}
        }}
      />

      <SensorInfoModal
        sensor={selectedSensor}
        sample={activeSample}
        config={config}
        onClose={() => setSelectedSensor(null)}
        onOpenChart={handleOpenChart}
        onOpenConfig={!isGuest ? () => setTab("config") : undefined}
        onUpdatePotRate={canConfigStm32 ? handleUpdatePotRate : undefined}
      />

      <DetailedChartModal
        open={chartModalOpen}
        onClose={() => setChartModalOpen(false)}
        initialMetric={chartModalMetric}
        samples={activeHistory}
        config={config}
        deviceId={deviceId}
        api={api}
      />

      <ConnectBackendModal
        open={connectModalOpen}
        initialUrl={apiUrl}
        busy={busy}
        error={authError}
        onClose={() => setConnectModalOpen(false)}
        onSubmit={handleBackendLogin}
        onRegister={handleBackendRegister}
      />

      {/* Khay thông báo nổi góc dưới phải — không làm nhảy bố cục sơ đồ khi hiện */}
      {(() => {
        const tankEmpty = activeSample?.tank_ok === false;
        const latestAlert = activeAlerts[0];
        const faultKey = tankEmpty ? "tank_empty" : latestAlert ? String(latestAlert.id) : "";
        const showFaultToast = Boolean(faultKey) && dismissedFaultKey !== faultKey;
        const showErrToast = Boolean(errorMsg);
        const showNoticeToast = Boolean(notice);
        if (!showFaultToast && !showErrToast && !showNoticeToast) return null;

        return (
          <div className="fixed bottom-4 right-4 left-4 sm:left-auto sm:w-[430px] z-40 flex flex-col gap-2.5 pointer-events-none">
            {showFaultToast && (
              <div className="pointer-events-auto rounded-2xl border border-rose-300 bg-rose-50/95 backdrop-blur-xs shadow-lg p-3.5 text-xs space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-extrabold text-rose-900">
                        {tankEmpty ? "CẢNH BÁO: Bồn nước đang cạn — đã khóa bơm & van" : latestAlert.type}
                      </div>
                      <div className="text-rose-700 mt-0.5 leading-relaxed">
                        {tankEmpty
                          ? "Kiểm tra cấp nước vào bồn và phao mức nước trước khi tưới tiếp."
                          : latestAlert.message}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDismissedFaultKey(faultKey)}
                    className="p-1 rounded-lg text-rose-400 hover:bg-rose-100 hover:text-rose-700 shrink-0"
                    title="Ẩn tạm (vẫn xem được trong Nhật ký)"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pl-6">
                  {!isGuest ? (
                    <button
                      type="button"
                      onClick={() => setTab("logs")}
                      className="text-rose-700 hover:underline font-semibold"
                    >
                      {activeAlerts.length > 1 ? `Xem tất cả (${activeAlerts.length}) trong Nhật ký` : "Xem Nhật ký"}
                    </button>
                  ) : <div />}
                  {canControl && (
                    <button
                      type="button"
                      disabled={!canControl || busy}
                      onClick={() => executeCommand("clear_fault")}
                      className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold disabled:opacity-40"
                    >
                      Xóa lỗi trên STM32
                    </button>
                  )}
                </div>
              </div>
            )}

            {showErrToast && (
              <div className="pointer-events-auto rounded-2xl border border-rose-300 bg-white/95 backdrop-blur-xs shadow-lg px-3.5 py-2.5 text-xs text-rose-800 flex items-start justify-between gap-2.5">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="font-semibold leading-relaxed">{errorMsg}</div>
                    {mode === "live" && /Backend|401|kết nối|fetch|HTTP|hết hạn|đăng nhập/i.test(errorMsg) && (
                      <button
                        type="button"
                        onClick={() => setConnectModalOpen(true)}
                        className="underline font-bold text-rose-700"
                      >
                        {/hết hạn/i.test(errorMsg) ? "Đăng nhập lại" : "Kiểm tra URL / Đăng nhập"}
                      </button>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setErrorMsg("")}
                  className="p-1 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-700 shrink-0"
                  aria-label="Đóng thông báo lỗi"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {showNoticeToast && (
              <div className="pointer-events-auto rounded-2xl border border-emerald-300 bg-emerald-50/95 backdrop-blur-xs shadow-lg px-3.5 py-2.5 text-xs text-emerald-900 flex items-start justify-between gap-2.5">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span className="font-medium leading-relaxed">{notice}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setNotice("")}
                  className="p-1 rounded-lg text-emerald-600 hover:bg-emerald-100 shrink-0"
                  aria-label="Đóng thông báo"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        );
      })()}

      <CsvExportModal
        open={csvModalOpen}
        onClose={() => setCsvModalOpen(false)}
        deviceId={deviceId}
        devices={devices}
        apiUrl={apiUrl}
      />

      <ConfirmActionModal
        open={confirmState.open}
        title={confirmState.title}
        description={confirmState.description}
        danger={confirmState.danger}
        allowSkipConfirm={confirmState.action !== "estop" && confirmState.action !== "reset_water"}
        onCancel={() => setConfirmState((s) => ({ ...s, open: false }))}
        onConfirm={(dontAskAgain) => {
          const { action, row } = confirmState;
          if (dontAskAgain && action !== "estop") {
            setConfirmControl(false);
          }
          setConfirmState((s) => ({ ...s, open: false }));
          executeCommand(action, row);
        }}
      />
    </div>
  );
}
