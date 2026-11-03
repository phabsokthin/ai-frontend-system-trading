"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  ChevronDown,
  Database,
  History,
  LayoutDashboard,
  Moon,
  Newspaper,
  RefreshCw,
  Sun,
  Zap,
} from "lucide-react";
import { useTheme } from "../context/ThemeContext";
import GoogleTranslate from "./GoogleTranslate";
import { syncApiDataToFirestore } from "../composable/useCollection";

const BACKEND_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

export default function Sidebar() {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();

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
  const isExness = pathname === "/exness-login";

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
        .then((r) => (r.ok ? r.json() : fetch(`${BACKEND_BASE_URL}/api/analysis/latest`).then((r2) => (r2.ok ? r2.json() : null))))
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
          ? (deduped[0] || null)
          : latestRes;

      // 3. Sync to Firebase collection 'analysis'
      const syncRes = await syncApiDataToFirestore({
        latestAnalysis: validLatest,
        analysisHistory: deduped.length > 0 ? deduped : validLatest ? [validLatest] : [],
        force: true,
      });

      if (syncRes.success) {
        const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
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
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-logo">
          <BarChart3 size={23} />
        </div>
        <div>
          <strong>GoldPilot</strong>
          <span>AI TRADING SYSTEM</span>
        </div>
      </div>

      <div className="nav-label">WORKSPACE</div>

      <nav className="navigation">
        <Link
          className={`nav-item ${isDashboard ? "active" : ""}`}
          href="/dashboard"
        >
          <LayoutDashboard size={18} />
          Dashboard
        </Link>
        <Link
          className={`nav-item ${isAnalysis ? "active" : ""}`}
          href="/chart"
        >
          <Activity size={18} />
          AI Analysis
        </Link>
        <Link
          className={`nav-item ${isHistory ? "active" : ""}`}
          href="/history"
        >
          <History size={18} />
          History
        </Link>
        <Link
          className="nav-item"
          href="https://news-forex.netlify.app/"
          target="_blank"
          rel="noopener noreferrer"
        >
          <Newspaper size={18} />
          Economic News
        </Link>
        <Link
          className={`nav-item ${isExness ? "active" : ""}`}
          href="/exness-login"
        >
          <Zap size={18} />
          Exness / MT5
        </Link>
      </nav>

      <div className="sidebar-bottom">
        {/* Firebase Analysis Collection Sync Card */}
        <div className="firebase-sync-card mb-2.5 p-2.5 rounded-xl border border-(--border) bg-(--panel) transition-all">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <div className="flex items-center gap-2 min-w-0">
              <span className={`p-1.5 rounded-lg ${isSyncing ? "bg-blue-500/15 text-blue-400" : syncSuccess ? "bg-emerald-500/15 text-emerald-400" : "bg-purple-500/15 text-purple-400"}`}>
                <Database size={14} />
              </span>
              <div className="min-w-0">
                <div className="text-[11px] font-bold tracking-tight truncate flex items-center gap-1.5">
                  Firestore Analysis
                  {syncSuccess && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />}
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
              <RefreshCw size={13} className={isSyncing ? "animate-spin text-blue-400" : ""} />
            </button>
          </div>

          <div className="flex items-center justify-between text-[9px] px-1 text-(--muted)">
            <span>{isSyncing ? "Fetching snapshots..." : syncSuccess ? `✓ Synced ${syncCount} docs` : syncError ? "Sync failed" : "History & Latest"}</span>
            <span className="font-mono text-[8px] uppercase tracking-wider text-emerald-500 font-semibold">Active</span>
          </div>

          {syncError && (
            <div className="text-[9px] text-rose-400 mt-1 truncate px-1" title={syncError}>
              {syncError}
            </div>
          )}
        </div>

        <div className="connection-card">
          <span className="online-dot" />
          <div>
            <strong>System Online</strong>
            <p>MetaTrader 5 Bridge</p>
          </div>
        </div>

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
    </aside>
  );
}
