"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  Bitcoin,
  CalendarDays,
  ChevronDown,
  Database,
  GlobeCode,
  History,
  LayoutDashboard,
  Menu,
  Moon,
  Newspaper,
  RefreshCw,
  Sun,
  X,
  Zap,
} from "lucide-react";
import { useTheme } from "../context/ThemeContext";
import GoogleTranslate from "./GoogleTranslate";
import { syncApiDataToFirestore } from "../composable/useCollection";

const BACKEND_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

export default function Sidebar() {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();

  // Sidebar expanded / collapsed state
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const [isMobile, setIsMobile] = useState<boolean>(false);
  const [mounted, setMounted] = useState<boolean>(false);

  // Firestore Analysis Sync State
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [lastSyncTime, setLastSyncTime] = useState<string>("");
  const [syncCount, setSyncCount] = useState<number>(0);
  const [syncSuccess, setSyncSuccess] = useState<boolean>(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const isSyncingRef = useRef<boolean>(false);

  const isDashboard = pathname === "/" || pathname === "/dashboard";
  const isAnalysis = pathname === "/chart";
  const isHistory = pathname === "/history";
  const isPnlSystem = pathname === "/pnlsystem";
  const isBtcUsd = pathname === "/btcusd";
  const isBtcNews = pathname === "/btc-news";
  const isExness = pathname === "/exness-login";

  // Check viewport width for responsive mobile vs desktop
  useEffect(() => {
    setMounted(true);

    const checkViewport = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
    };

    checkViewport();

    // Read stored user preference if present
    try {
      const saved = localStorage.getItem("goldpilot_sidebar_expanded");
      if (saved !== null) {
        setIsExpanded(saved === "true");
      } else {
        // Default: collapsed so user can expand via hamburger menu
        setIsExpanded(false);
      }
    } catch {}

    window.addEventListener("resize", checkViewport);
    return () => window.removeEventListener("resize", checkViewport);
  }, []);

  // Update layout main-content margin & trigger chart resize when expanded state changes
  useEffect(() => {
    const mainContent = document.querySelector(".main-content") as HTMLElement | null;
    if (mainContent) {
      mainContent.style.transition =
        "margin-left 0.25s cubic-bezier(0.4, 0, 0.2, 1), width 0.25s cubic-bezier(0.4, 0, 0.2, 1)";

      if (isMobile) {
        mainContent.style.marginLeft = "0px";
        mainContent.style.width = "100%";
      } else {
        if (isExpanded) {
          mainContent.style.marginLeft = "245px";
          mainContent.style.width = "calc(100% - 245px)";
        } else {
          mainContent.style.marginLeft = "72px";
          mainContent.style.width = "calc(100% - 72px)";
        }
      }
    }

    // Trigger resize after transition so TradingView / LightweightCharts redraws smoothly
    const timer = setTimeout(() => {
      window.dispatchEvent(new Event("resize"));
    }, 260);

    return () => clearTimeout(timer);
  }, [isExpanded, isMobile]);

  // Toggle expanded state and persist to localStorage
  const toggleSidebar = useCallback(() => {
    setIsExpanded((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("goldpilot_sidebar_expanded", String(next));
      } catch {}
      return next;
    });
  }, []);

  // Close sidebar on mobile when navigating
  const handleNavClick = useCallback(() => {
    if (isMobile) {
      setIsExpanded(false);
    }
  }, [isMobile]);

  // Fetch historical analysis snapshots and sync to Firebase collection 'analysis'
  const handleSyncHistoricalAnalysis = useCallback(async () => {
    if (isSyncingRef.current) return;
    isSyncingRef.current = true;
    setIsSyncing(true);
    setSyncError(null);

    try {
      // 1. Fetch historical analysis snapshots (up to 50 snapshots from backend MongoDB)
      const histPromise = fetch(`${BACKEND_BASE_URL}/api/analysis/history?limit=50`)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);

      // 2. Fetch latest scheduled analysis
      const latestPromise = fetch(`${BACKEND_BASE_URL}/api/signals/latest`)
        .then((r) =>
          r.ok
            ? r.json()
            : fetch(`${BACKEND_BASE_URL}/api/analysis/latest`).then((r2) => (r2.ok ? r2.json() : null))
        )
        .catch(() => null);

      const [histRes, latestRes] = await Promise.all([histPromise, latestPromise]);

      const rawHistory = Array.isArray(histRes?.history) ? histRes.history : [];

      // Deduplicate snapshots by 5-minute candle and exclude stale cross-date duplicate
      const deduped: any[] = [];
      const seenCandles = new Set<string>();

      // Sort descending (newest first)
      const sortedHistory = [...rawHistory].sort((a, b) => {
        const tA = new Date(a.timestamp_utc || a.created_at || 0).getTime();
        const tB = new Date(b.timestamp_utc || b.created_at || 0).getTime();
        return tB - tA;
      });

      for (const item of sortedHistory) {
        if (!item || item.timestamp_utc === "2026-10-23T01:33:26.274051+00:00") continue;
        const t = new Date(item.timestamp_utc || item.created_at || 0).getTime();
        let candleKey = String(item._id || "");
        if (!isNaN(t) && t > 0) {
          candleKey = `${Math.floor(t / (5 * 60 * 1000))}_${item.symbol || "XAU/USD"}`;
        }
        if (!seenCandles.has(candleKey)) {
          seenCandles.add(candleKey);
          deduped.push(item);
        }
      }

      const validLatest =
        latestRes?.timestamp_utc === "2026-10-23T01:33:26.274051+00:00"
          ? deduped[0] || null
          : latestRes;

      // 3. Sync to Firebase collection 'analysis'
      const syncRes = await syncApiDataToFirestore({
        latestAnalysis: validLatest,
        analysisHistory: deduped.length > 0 ? deduped : validLatest ? [validLatest] : [],
        force: true,
      });

      if (syncRes.success) {
        const timeStr = new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        });
        setLastSyncTime(timeStr);
        setSyncCount(syncRes.analysisPushed);
        setSyncSuccess(true);
        setTimeout(() => setSyncSuccess(false), 4000);
      } else {
        setSyncError(syncRes.error || "Sync failed");
      }
    } catch (err: any) {
      setSyncError(err?.message || "Sync failed");
    } finally {
      isSyncingRef.current = false;
      setIsSyncing(false);
    }
  }, []);

  // Run initial sync on mount and periodically every 2 minutes
  useEffect(() => {
    handleSyncHistoricalAnalysis();
    const interval = setInterval(() => {
      handleSyncHistoricalAnalysis();
    }, 120000);

    return () => clearInterval(interval);
  }, [handleSyncHistoricalAnalysis]);

  return (
    <>
      {/* Mobile Floating Hamburger Toggle Button (when sidebar is closed) */}
      {isMobile && !isExpanded && (
        <button
          type="button"
          onClick={toggleSidebar}
          className="fixed top-4 left-4 z-40 p-2.5 rounded-xl bg-(--panel) hover:bg-(--panel-hover) border border-(--border) text-(--text) shadow-lg cursor-pointer flex items-center justify-center transition-all active:scale-95"
          title="Open Menu (☰)"
          aria-label="Open Menu"
        >
          <Menu size={20} className="text-(--blue)" />
        </button>
      )}

      {/* Mobile Backdrop Overlay */}
      {isMobile && isExpanded && (
        <div
          onClick={() => setIsExpanded(false)}
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-40 transition-opacity"
          aria-label="Close sidebar backdrop"
        />
      )}

      {/* Main Sidebar Aside */}
      <aside
        className="sidebar"
        style={{
          width: isMobile ? (isExpanded ? "260px" : "0px") : isExpanded ? "245px" : "72px",
          padding: isMobile
            ? isExpanded
              ? "25px 16px 15px"
              : "0px"
            : isExpanded
            ? "25px 16px 15px"
            : "20px 10px 15px",
          transform: isMobile && !isExpanded ? "translateX(-100%)" : "translateX(0)",
          transition:
            "width 0.25s cubic-bezier(0.4, 0, 0.2, 1), transform 0.25s cubic-bezier(0.4, 0, 0.2, 1), padding 0.25s ease, background 0.2s, border-color 0.2s",
          zIndex: isMobile ? 50 : 20,
          overflowX: "hidden",
          overflowY: "auto",
          visibility: isMobile && !isExpanded ? "hidden" : "visible",
        }}
      >
        {isExpanded ? (
          /* ==================== EXPANDED SIDEBAR VIEW ==================== */
          <>
            {/* Brand Header with Hamburger Toggle */}
            <div className="brand flex items-center justify-between pb-6 pt-1 px-1 mb-2 border-b border-(--border)/40">
              <div className="flex items-center gap-3 min-w-0">
                <div className="brand-logo shrink-0">
                  <BarChart3 size={22} />
                </div>
                <div className="min-w-0">
                  <strong className="truncate">GoldPilot</strong>
                  <span className="truncate">AI TRADING SYSTEM</span>
                </div>
              </div>

              <button
                type="button"
                onClick={toggleSidebar}
                className="p-2 rounded-lg text-(--muted) hover:text-(--text) hover:bg-(--panel-hover) border border-transparent hover:border-(--border) transition-all cursor-pointer shrink-0 ml-1"
                title={isMobile ? "Close menu" : "Collapse sidebar (☰)"}
                aria-label="Toggle sidebar"
              >
                {isMobile ? <X size={19} /> : <Menu size={19} />}
              </button>
            </div>

            <div className="nav-label">WORKSPACE</div>

            <nav className="navigation">
              <Link
                className={`nav-item ${isDashboard ? "active" : ""}`}
                href="/dashboard"
                onClick={handleNavClick}
              >
                <LayoutDashboard size={18} />
                <span>Dashboard</span>
              </Link>
              <Link
                className={`nav-item ${isAnalysis ? "active" : ""}`}
                href="/chart"
                onClick={handleNavClick}
              >
                <GlobeCode size={18} />
                <span>XAUUSD</span>
              </Link>
              <Link
                className={`nav-item ${isHistory ? "active" : ""}`}
                href="/history"
                onClick={handleNavClick}
              >
                <History size={18} />
                <span>History</span>
              </Link>
              <Link
                className={`nav-item ${isPnlSystem ? "active" : ""}`}
                href="/pnlsystem"
                onClick={handleNavClick}
              >
                <CalendarDays size={18} />
                <span>PnL System</span>
              </Link>
              <Link
                className={`nav-item ${isBtcUsd ? "active" : ""}`}
                href="/btcusd"
                onClick={handleNavClick}
              >
                <Bitcoin size={18} />
                <span>BTC/USD</span>
              </Link>
              <Link
                className={`nav-item ${isBtcNews ? "active" : ""}`}
                href="/btc-news"
                onClick={handleNavClick}
              >
                <Newspaper size={18} />
                <span>BTC News</span>
              </Link>
              <Link
                className="nav-item"
                href="https://news-forex.netlify.app/"
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleNavClick}
              >
                <Newspaper size={18} />
                <span>Economic News</span>
              </Link>
            </nav>

            <div className="sidebar-bottom">
              {/* Firebase Analysis Collection Sync Card */}
              <div className="firebase-sync-card mb-2.5 p-2.5 rounded-xl border border-(--border) bg-(--panel) transition-all">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`p-1.5 rounded-lg ${
                        isSyncing
                          ? "bg-blue-500/15 text-blue-400"
                          : syncSuccess
                          ? "bg-emerald-500/15 text-emerald-400"
                          : "bg-purple-500/15 text-purple-400"
                      }`}
                    >
                      <Database size={14} />
                    </span>
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold tracking-tight truncate flex items-center gap-1.5">
                        Firestore Analysis
                        {syncSuccess && (
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                        )}
                      </div>
                      <div className="text-[9px] text-(--muted) truncate">
                        {lastSyncTime ? `Synced: ${lastSyncTime}` : "Auto Sync Active"}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleSyncHistoricalAnalysis}
                    disabled={isSyncing}
                    title="Fetch historical analysis snapshots & sync to Firebase"
                    className="p-1.5 rounded-lg bg-(--panel-hover) hover:bg-(--border) text-(--text) transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
                  >
                    <RefreshCw
                      size={13}
                      className={isSyncing ? "animate-spin text-blue-400" : ""}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between text-[9px] px-1 text-(--muted)">
                  <span>
                    {isSyncing
                      ? "Fetching snapshots..."
                      : syncSuccess
                      ? `✓ Synced ${syncCount} docs`
                      : syncError
                      ? "Sync failed"
                      : "History & Latest"}
                  </span>
                  <span className="font-mono text-[8px] uppercase tracking-wider text-emerald-500 font-semibold">
                    Active
                  </span>
                </div>

                {syncError && (
                  <div className="text-[9px] text-rose-400 mt-1 truncate px-1" title={syncError}>
                    {syncError}
                  </div>
                )}
              </div>

              {/* <div className="connection-card">
                <span className="online-dot" />
                <div>
                  <strong>System Online</strong>
                  <p>MetaTrader 5 Bridge</p>
                </div>
              </div> */}

              {/* Language Translator (KH / ENG) */}
              <GoogleTranslate variant="sidebar" />

              {/* Theme Toggle Button */}
              <button
                type="button"
                onClick={toggleTheme}
                className="nav-item w-full flex items-center justify-between mb-1.5 cursor-pointer border border-transparent hover:border-(--border) transition-all"
                title={`Switch to ${theme === "dark" ? "Light" : "Dark"} Mode`}
              >
                <div className="flex items-center gap-3">
                  {theme === "dark" ? (
                    <Sun size={18} className="text-amber-400" />
                  ) : (
                    <Moon size={18} className="text-blue-600" />
                  )}
                  <span>{theme === "dark" ? "Light Mode" : "Dark Mode"}</span>
                </div>
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-(--panel-hover) text-(--muted)">
                  {theme}
                </span>
              </button>

              <div className="profile">
                <div className="avatar">AI</div>
                <div className="profile-info">
                  <strong>Trading System</strong>
                  <span>Administrator</span>
                </div>
                <ChevronDown size={16} />
              </div>
            </div>
          </>
        ) : (
          /* ==================== COLLAPSED SIDEBAR VIEW ==================== */
          <>
            {/* Top Hamburger Menu Button + Compact Logo */}
            <div className="flex flex-col items-center gap-2 pb-4 pt-1 mb-3 border-b border-(--border)/40 w-full">
              <button
                type="button"
                onClick={toggleSidebar}
                className="p-2.5 rounded-xl bg-(--panel-hover) hover:bg-(--border) text-(--text) transition-all cursor-pointer shadow-sm hover:scale-105 active:scale-95 flex items-center justify-center group"
                title="Expand menu (Click to expand)"
                aria-label="Expand menu"
              >
                <Menu size={20} className="text-(--blue) group-hover:text-white transition-colors" />
              </button>
              <div
                onClick={toggleSidebar}
                className="brand-logo w-9 h-9 rounded-xl grid place-items-center text-slate-950 bg-linear-to-br from-sky-400 to-blue-600 shadow-sm cursor-pointer hover:opacity-90 transition-opacity"
                title="GoldPilot AI Trading System - Click to expand"
              >
                <BarChart3 size={19} />
              </div>
            </div>

            {/* Icon Navigation with Tooltips */}
            <nav className="flex flex-col items-center gap-2 w-full">
              <Link
                href="/dashboard"
                title="Dashboard"
                className={`p-3 rounded-xl flex items-center justify-center transition-all ${
                  isDashboard
                    ? "bg-(--panel-hover) text-(--blue) shadow-sm border border-(--blue)/30"
                    : "text-(--muted) hover:text-(--text) hover:bg-(--panel-hover) border border-transparent"
                }`}
              >
                <LayoutDashboard size={20} />
              </Link>
              <Link
                href="/chart"
                title="AI Analysis"
                className={`p-3 rounded-xl flex items-center justify-center transition-all ${
                  isAnalysis
                    ? "bg-(--panel-hover) text-(--blue) shadow-sm border border-(--blue)/30"
                    : "text-(--muted) hover:text-(--text) hover:bg-(--panel-hover) border border-transparent"
                }`}
              >
                <Activity size={20} />
              </Link>
              <Link
                href="/history"
                title="History"
                className={`p-3 rounded-xl flex items-center justify-center transition-all ${
                  isHistory
                    ? "bg-(--panel-hover) text-(--blue) shadow-sm border border-(--blue)/30"
                    : "text-(--muted) hover:text-(--text) hover:bg-(--panel-hover) border border-transparent"
                }`}
              >
                <History size={20} />
              </Link>
              <Link
                href="/pnlsystem"
                title="PnL System"
                className={`p-3 rounded-xl flex items-center justify-center transition-all ${
                  isPnlSystem
                    ? "bg-(--panel-hover) text-(--blue) shadow-sm border border-(--blue)/30"
                    : "text-(--muted) hover:text-(--text) hover:bg-(--panel-hover) border border-transparent"
                }`}
              >
                <CalendarDays size={20} />
              </Link>
              <Link
                href="/btcusd"
                title="BTC/USD"
                className={`p-3 rounded-xl flex items-center justify-center transition-all ${
                  isBtcUsd
                    ? "bg-(--panel-hover) text-(--blue) shadow-sm border border-(--blue)/30"
                    : "text-(--muted) hover:text-(--text) hover:bg-(--panel-hover) border border-transparent"
                }`}
              >
                <Bitcoin size={20} />
              </Link>
              <Link
                href="/btc-news"
                title="BTC News"
                className={`p-3 rounded-xl flex items-center justify-center transition-all ${
                  isBtcNews
                    ? "bg-(--panel-hover) text-(--blue) shadow-sm border border-(--blue)/30"
                    : "text-(--muted) hover:text-(--text) hover:bg-(--panel-hover) border border-transparent"
                }`}
              >
                <Newspaper size={20} />
              </Link>
              <Link
                href="https://news-forex.netlify.app/"
                target="_blank"
                rel="noopener noreferrer"
                title="Economic News"
                className="p-3 rounded-xl flex items-center justify-center text-(--muted) hover:text-(--text) hover:bg-(--panel-hover) border border-transparent transition-all"
              >
                <Newspaper size={20} />
              </Link>
            </nav>

            <div className="sidebar-bottom flex flex-col items-center gap-3 w-full">
              {/* Compact Firestore Analysis Sync Button */}
              <button
                type="button"
                onClick={handleSyncHistoricalAnalysis}
                disabled={isSyncing}
                title={
                  isSyncing
                    ? "Syncing Firestore Analysis snapshots..."
                    : syncSuccess
                    ? `Firestore Synced (${syncCount} docs) - Click to resync`
                    : syncError
                    ? `Sync Error: ${syncError} - Click to retry`
                    : lastSyncTime
                    ? `Firestore Synced: ${lastSyncTime} - Click to sync`
                    : "Firestore Analysis - Click to sync"
                }
                className="w-10 h-10 rounded-xl bg-(--panel) hover:bg-(--panel-hover) border border-(--border) flex items-center justify-center relative transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed group shadow-sm hover:scale-105 active:scale-95"
              >
                <Database
                  size={17}
                  className={
                    isSyncing
                      ? "text-blue-400"
                      : syncSuccess
                      ? "text-emerald-400"
                      : "text-purple-400"
                  }
                />
                {isSyncing ? (
                  <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-blue-500 rounded-full flex items-center justify-center shadow-xs">
                    <RefreshCw size={8} className="animate-spin text-white" />
                  </span>
                ) : syncSuccess ? (
                  <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-emerald-400 rounded-full animate-ping" />
                ) : (
                  <span className="absolute top-1 right-1 w-1.5 h-1.5 bg-emerald-500 rounded-full" />
                )}
              </button>

              {/* Compact System Online status dot */}
              <div
                className="w-10 h-10 rounded-xl bg-(--panel) border border-(--border) flex items-center justify-center shadow-xs"
                title="System Online: MetaTrader 5 Bridge connected"
              >
                <span className="online-dot" />
              </div>

              {/* Compact Theme toggle */}
              <button
                type="button"
                onClick={toggleTheme}
                className="w-10 h-10 rounded-xl bg-(--panel) hover:bg-(--panel-hover) border border-(--border) flex items-center justify-center transition-all cursor-pointer shadow-xs hover:scale-105 active:scale-95"
                title={`Switch to ${theme === "dark" ? "Light" : "Dark"} Mode`}
              >
                {theme === "dark" ? (
                  <Sun size={17} className="text-amber-400" />
                ) : (
                  <Moon size={17} className="text-blue-500" />
                )}
              </button>

              {/* Compact Profile Avatar */}
              <div
                className="avatar cursor-pointer hover:scale-105 transition-transform"
                title="Trading System Administrator (Click to expand)"
                onClick={toggleSidebar}
              >
                AI
              </div>
            </div>
          </>
        )}
      </aside>
    </>
  );
}
