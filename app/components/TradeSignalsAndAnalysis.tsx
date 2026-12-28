"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Clock,
  Cloud,
  Compass,
  Layers,
  Newspaper,
  RefreshCw,
  RotateCcw,
  Shield,
  ShieldAlert,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Trophy,
  Wallet,
  Zap,
} from "lucide-react";
import { syncApiDataToFirestore, resetFirestoreSyncCache } from "../composable/useCollection";
import { getSlRiskPoints, normalizeSetupRisk } from "../utils/riskLevels";

const BACKEND_BASE_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ??
  process.env.NEXT_PUBLIC_MARKET_API_URL?.replace(/\/api\/candles\/?$/, "") ??
  "http://localhost:8000";

type ActivePosition = {
  id?: string;
  direction?: string;
  entry_price?: number;
  stop_loss?: number;
  take_profit?: number;
  sl?: number;
  tp?: number;
  tp1?: number;
  tp2?: number;
  tp3?: number;
  status?: string;
  reason?: string;
  entry_reason?: string;
  entry_time?: string;
  current_price?: number;
  unrealized_pnl_points?: number;
};

type TradeHistoryItem = {
  id: string;
  symbol?: string;
  direction: "BUY" | "SELL";
  entry_price: number;
  exit_price?: number;
  stop_loss?: number;
  take_profit?: number;
  sl?: number;
  tp?: number;
  tp1?: number;
  tp2?: number;
  tp3?: number;
  final_pnl_points?: number;
  pnl_points?: number;
  status: string;
  exit_reason?: string;
  entry_time?: string;
  exit_time?: string;
  timeframe?: string;
};

type SignalItem = {
  setup_id?: string;
  analysis_id?: string;
  timestamp_utc: string;
  symbol: string;
  signal: "BUY" | "SELL" | "WAIT";
  action?: string;
  price?: number;
  stop_loss?: number;
  take_profit?: number;
  reason?: string;
  setup?: {
    direction?: string;
    entry_price?: number;
    stop_loss?: number;
    take_profit?: number;
    tp1?: number;
    tp2?: number;
    tp3?: number;
    confidence?: string;
    risk_reward_ratio?: number;
    reasons?: string[];
  };
  is_new_entry?: boolean;
};

type LatestAnalysis = {
  timestamp_utc?: string;
  symbol?: string;
  price?: number;
  current_price?: number;
  signal?: string;
  action?: string;
  trade_status?: string;
  reason?: string;
  stop_loss?: number;
  take_profit?: number;
  tp?: number;
  sl?: number;
  multi_timeframe?: {
    analysis_timeframe?: string;
    htf_trend?: string;
    htf_rsi?: number;
    entry_timeframe?: string;
    entry_signal?: string;
    ltf_signal?: string;
    timeframe_aligned?: boolean;
  };
  support_resistance?: {
    current_price?: number;
    pivot_point?: number;
    classic?: {
      pivot?: number;
      r1?: number;
      r2?: number;
      r3?: number;
      s1?: number;
      s2?: number;
      s3?: number;
    };
    nearest_support?: number;
    nearest_resistance?: number;
    distance_to_support?: number;
    distance_to_resistance?: number;
    zone?: string;
  };
  news_filter?: {
    allowed?: boolean;
    reason?: string;
    news_analysis?: {
      status?: string;
      has_news_today?: boolean;
      market_news_note?: string;
      active_blocking_event?: { name?: string; time?: string };
      next_event?: { name?: string; time?: string; minutes_until?: number; hours_until?: number; impact?: string };
      todays_events?: Array<{ name: string; title?: string; time: string; currency: string; impact: string; forecast?: string; previous?: string }>;
      upcoming_events?: Array<{ name: string; title?: string; time: string; currency: string; impact: string; minutes_until?: number; hours_until?: number; forecast?: string; previous?: string }>;
      recent_past_events?: Array<{ name: string; title?: string; time: string; currency: string; impact: string; minutes_ago?: number; forecast?: string; previous?: string }>;
    };
  };
  news_analysis?: {
    status?: string;
    has_news_today?: boolean;
    market_news_note?: string;
    active_blocking_event?: { name?: string; time?: string };
    next_event?: { name?: string; time?: string; minutes_until?: number; hours_until?: number; impact?: string };
    todays_events?: Array<{ name: string; title?: string; time: string; currency: string; impact: string; forecast?: string; previous?: string }>;
    upcoming_events?: Array<{ name: string; title?: string; time: string; currency: string; impact: string; minutes_until?: number; hours_until?: number; forecast?: string; previous?: string }>;
    recent_past_events?: Array<{ name: string; title?: string; time: string; currency: string; impact: string; minutes_ago?: number; forecast?: string; previous?: string }>;
  };
  technical_indicators?: {
    ema9?: number;
    ema21?: number;
    ema50?: number;
    ema200?: number;
    rsi14?: number;
    atr14?: number;
    macd?: {
      macd?: number;
      signal?: number;
      hist?: number;
    };
  };
  ai_analysis?: {
    enabled?: boolean;
    status?: string;
    provider?: string;
    model?: string;
    ai_bias?: string;
    ai_confidence?: number;
    risk_suggestion?: {
      risk_mode?: string;
      atr_stop_multiplier?: number;
      risk_reward_ratio?: number;
      min_sl_risk?: number;
      max_sl_risk?: number;
      risk_reasoning?: string;
    };
    reasoning?: string;
    reason?: string;
    commentary?: {
      trend?: string;
      ai_confidence?: number;
      support_resistance_view?: string;
      ema_macd_view?: string;
      news_impact_view?: string;
      previous_news_view?: string;
      risk_suggestion?: {
        risk_mode?: string;
        atr_stop_multiplier?: number;
        risk_reward_ratio?: number;
        min_sl_risk?: number;
        max_sl_risk?: number;
        risk_reasoning?: string;
      };
      risk_notes?: string[];
      summary?: string;
      suggested_view?: string;
    } | null;
  };
  risk_config?: {
    source?: string;
    risk_mode?: string;
    atr_multiplier?: number;
    risk_reward?: number;
    min_sl_risk?: number;
    max_sl_risk?: number;
    risk_reasoning?: string;
  };
  signal_validation?: {
    approved?: boolean;
    raw_signal?: string;
    validated_signal?: string;
    confidence_score?: number;
    confidence_label?: string;
    model_agreement?: boolean | null;
    ai_bias?: string | null;
    sl_valid?: boolean;
    tp_valid?: boolean;
    sl?: number | null;
    tp?: number | null;
    risk_reward_ratio?: number | null;
    risk_checks?: Array<{ check: string; passed: boolean; detail: string }>;
    warnings?: string[];
  };
};

type AnalysisHistoryItem = {
  _id?: string;
  timestamp_utc: string;
  candle_time?: string;
  symbol: string;
  is_new_entry?: boolean;
  price?: number;
  current_price?: number;
  signal?: string;
  action?: string;
  reason?: string;
  multi_timeframe?: {
    analysis_timeframe?: string;
    htf_trend?: string;
    htf_rsi?: number;
    entry_signal?: string;
  };
  support_resistance?: {
    pivot_point?: number;
    classic?: {
      pivot?: number;
      r1?: number;
      s1?: number;
    };
  };
  created_at?: string;
};

interface TradeSignalsAndAnalysisProps {
  initialTab?: "signals" | "trades" | "analysis";
}

export default function TradeSignalsAndAnalysis({
  initialTab = "signals",
}: TradeSignalsAndAnalysisProps) {
  const [activeTab, setActiveTab] = useState<"signals" | "trades" | "analysis">(initialTab);
  const [symbolFilter, setSymbolFilter] = useState<"ALL" | "XAU/USD" | "BTC/USD">("ALL");
  const [activeTrade, setActiveTrade] = useState<ActivePosition | null>(null);
  const [tradeHistory, setTradeHistory] = useState<TradeHistoryItem[]>([]);
  const [signalsHistory, setSignalsHistory] = useState<SignalItem[]>([]);
  const [analysisHistory, setAnalysisHistory] = useState<AnalysisHistoryItem[]>([]);
  const [latestAnalysis, setLatestAnalysis] = useState<LatestAnalysis | null>(null);
  const [marketStatus, setMarketStatus] = useState<{ is_market_closed: boolean; reason: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [lastRefreshed, setLastRefreshed] = useState<string>("");
  const [firestoreSyncedTime, setFirestoreSyncedTime] = useState<string>("");
  const [firestoreSyncError, setFirestoreSyncError] = useState<string>("");
  const [firestoreSyncStats, setFirestoreSyncStats] = useState<{ trades: number; signals: number; analysis: number } | null>(null);
  const [isSyncingFirestore, setIsSyncingFirestore] = useState<boolean>(false);
  const [autoRefresh, setAutoRefresh] = useState(true);

  // Trigger manual force sync to Firestore
  const handleForceFirestoreSync = async () => {
    setIsSyncingFirestore(true);
    setFirestoreSyncError("");
    try {
      const syncRes = await syncApiDataToFirestore({
        activeTrade,
        trades: tradeHistory,
        signals: signalsHistory,
        latestAnalysis:
          latestAnalysis?.timestamp_utc === "2026-10-23T01:33:26.274051+00:00"
            ? (analysisHistory[0] || null)
            : latestAnalysis,
        analysisHistory,
        force: true,
      });

      if (syncRes.success) {
        setFirestoreSyncedTime(new Date().toLocaleTimeString());
        setFirestoreSyncStats({
          trades: syncRes.tradesPushed,
          signals: syncRes.signalsPushed,
          analysis: syncRes.analysisPushed,
        });
        setFirestoreSyncError("");
      } else {
        setFirestoreSyncError(syncRes.error || "Firestore sync failed");
      }
    } catch (err: any) {
      setFirestoreSyncError(err?.message || String(err));
    } finally {
      setIsSyncingFirestore(false);
    }
  };

  // Fetch all live data
  const fetchData = useCallback(async () => {
    try {
      // 0. Fetch market status
      const marketPromise = fetch(`${BACKEND_BASE_URL}/api/market/status`)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);

      // 1. Fetch active trade
      const activePromise = fetch(`${BACKEND_BASE_URL}/api/trades/active`)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);

      // 2. Fetch trade history
      const historyPromise = fetch(`${BACKEND_BASE_URL}/api/trades/history?limit=30`)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);

      // 3. Fetch signal history
      const signalsPromise = fetch(`${BACKEND_BASE_URL}/api/signals/history?limit=30`)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);

      // 4. Fetch latest scheduled analysis
      const analysisPromise = fetch(`${BACKEND_BASE_URL}/api/signals/latest`)
        .then((r) => (r.ok ? r.json() : fetch(`${BACKEND_BASE_URL}/api/analysis/latest`).then((r2) => (r2.ok ? r2.json() : null))))
        .catch(() => null);

      // 5. Fetch historical analysis snapshots for BOTH XAU/USD and BTC/USD so "All" always combines both
      const analysisHistoryPromise = Promise.all([
        fetch(`${BACKEND_BASE_URL}/api/analysis/history?limit=40&symbol=XAU/USD`)
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        fetch(`${BACKEND_BASE_URL}/api/analysis/history?limit=40&symbol=BTC/USD`)
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        fetch(`${BACKEND_BASE_URL}/api/analysis/history?limit=40`)
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ]).then(([xauRes, btcRes, allRes]) => {
        const merged: AnalysisHistoryItem[] = [];
        const seenIds = new Set<string>();
        for (const res of [xauRes, btcRes, allRes]) {
          if (res && Array.isArray(res.history)) {
            for (const row of res.history) {
              const idKey = String(row._id || `${row.symbol || "XAU/USD"}_${row.timestamp_utc}`);
              if (!seenIds.has(idKey)) {
                seenIds.add(idKey);
                merged.push(row);
              }
            }
          }
        }
        return { history: merged };
      });

      const [marketRes, activeRes, historyRes, signalsRes, analysisRes, analysisHistRes] = await Promise.all([
        marketPromise,
        activePromise,
        historyPromise,
        signalsPromise,
        analysisPromise,
        analysisHistoryPromise,
      ]);

      if (marketRes) {
        setMarketStatus(marketRes);
      } else {
        const day = new Date().getUTCDay();
        const isWknd = day === 0 || day === 6;
        setMarketStatus({
          is_market_closed: isWknd,
          reason: isWknd ? "Weekend market closure (Saturday & Sunday)" : "Market is open",
        });
      }

      if (activeRes && activeRes.active && (activeRes.position || activeRes.setup)) {
        const rawActive = activeRes.position || activeRes.setup;
        setActiveTrade(activeRes.position ? rawActive : normalizeSetupRisk(rawActive));
      } else {
        setActiveTrade(null);
      }

      // Order trades DESC (newest exit or entry time first)
      if (historyRes && Array.isArray(historyRes.trades)) {
        const sortedTrades = [...historyRes.trades].sort((a, b) => {
          const tA = new Date(a.exit_time || a.entry_time || a.created_at || 0).getTime();
          const tB = new Date(b.exit_time || b.entry_time || b.created_at || 0).getTime();
          return tB - tA;
        });
        setTradeHistory(sortedTrades);
      }

      // Order signals DESC (newest signal timestamp first)
      if (signalsRes && Array.isArray(signalsRes.signals)) {
        const sortedSignals = [...signalsRes.signals].sort((a, b) => {
          const tA = new Date(a.timestamp_utc || a.created_at || 0).getTime();
          const tB = new Date(b.timestamp_utc || b.created_at || 0).getTime();
          return tB - tA;
        });
        setSignalsHistory(sortedSignals);
      }

      if (analysisRes) {
        setLatestAnalysis(analysisRes);
      }

      // Order analysis snapshots DESC (newest timestamp first), deduplicating within same 5m candle
      let dedupedAnalysis: AnalysisHistoryItem[] = [];
      if (analysisHistRes && Array.isArray(analysisHistRes.history)) {
        const sortedAnalysis = [...analysisHistRes.history].sort((a, b) => {
          const tA = new Date(a.timestamp_utc || a.created_at || 0).getTime();
          const tB = new Date(b.timestamp_utc || b.created_at || 0).getTime();
          return tB - tA;
        });

        const seenCandles = new Set<string>();
        const lastStateBySym = new Map<string, string>();

        for (const item of sortedAnalysis) {
          if (item.timestamp_utc === "2026-10-23T01:33:26.274051+00:00") continue;

          const symKey = (item.symbol || "XAU/USD").toUpperCase().includes("BTC") ? "BTC/USD" : "XAU/USD";
          const currentP = item.current_price ?? item.price;
          const pStr = currentP != null ? Number(currentP).toFixed(2) : "";
          const trendStr = item.multi_timeframe?.htf_trend || "";
          const sigStr = item.signal || "";
          const stateSig = `${pStr}_${trendStr}_${sigStr}`;
          const isEntry = Boolean(item.is_new_entry);
          const isClose = typeof item.action === "string" && item.action.startsWith("CLOSE");

          // Suppress consecutive identical duplicate snapshots per symbol unless it's a new entry or trade close
          if (!isEntry && !isClose && lastStateBySym.get(symKey) === stateSig) {
            continue;
          }

          const t = new Date(item.timestamp_utc || item.created_at || 0).getTime();
          let candleKey = String(item._id || "");
          if (item.candle_time) {
            candleKey = `${item.candle_time}_${symKey}`;
          } else if (!isNaN(t) && t > 0) {
            candleKey = `${Math.floor(t / (5 * 60 * 1000))}_${symKey}`;
          }

          if (!seenCandles.has(candleKey)) {
            seenCandles.add(candleKey);
            lastStateBySym.set(symKey, stateSig);
            dedupedAnalysis.push(item);
          }
        }
        setAnalysisHistory(dedupedAnalysis);
      }

      // Synchronize and push API data to Firestore collections: active trade, trades, signals, and latest analysis
      syncApiDataToFirestore({
        activeTrade: activeRes?.active ? (activeRes.position || activeRes.setup) : null,
        trades: historyRes?.trades,
        signals: signalsRes?.signals,
        latestAnalysis:
          analysisRes?.timestamp_utc === "2026-10-23T01:33:26.274051+00:00"
            ? (dedupedAnalysis[0] || null)
            : analysisRes,
        analysisHistory: dedupedAnalysis.length > 0 ? dedupedAnalysis : analysisRes ? [analysisRes] : [],
      }).then((syncRes) => {
        if (syncRes.success) {
          setFirestoreSyncedTime(new Date().toLocaleTimeString());
          setFirestoreSyncError("");
          setFirestoreSyncStats({
            trades: syncRes.tradesPushed,
            signals: syncRes.signalsPushed,
            analysis: syncRes.analysisPushed,
          });
        } else {
          console.warn("[TradeSignalsAndAnalysis] Background Firestore sync reported error:", syncRes.error);
          setFirestoreSyncError(syncRes.error || "Sync error");
        }
      }).catch((syncErr) => {
        console.warn("[TradeSignalsAndAnalysis] Background Firestore sync error:", syncErr);
        setFirestoreSyncError(String(syncErr));
      });

      setLastRefreshed(new Date().toLocaleTimeString());
    } catch {
      // ignore
    }
  }, []);

  // Initial & Interval refresh
  useEffect(() => {
    fetchData();
    if (!autoRefresh) return;
    const interval = setInterval(fetchData, 4000);
    return () => clearInterval(interval);
  }, [fetchData, autoRefresh]);

  // Handle URL hash navigation
  useEffect(() => {
    const handleHash = () => {
      if (typeof window !== "undefined") {
        const hash = window.location.hash;
        if (hash === "#trades") setActiveTab("trades");
        else if (hash === "#analysis" || hash === "#performance") setActiveTab("analysis");
        else if (hash === "#signals") setActiveTab("signals");
      }
    };
    handleHash();
    window.addEventListener("hashchange", handleHash);
    return () => window.removeEventListener("hashchange", handleHash);
  }, []);

  const handleManualRefresh = async () => {
    setLoading(true);
    await fetchData();
    setTimeout(() => setLoading(false), 500);
  };

  const handleResetActiveTrade = async () => {
    if (!confirm("Are you sure you want to emergency-reset the active position?")) return;
    try {
      await fetch(`${BACKEND_BASE_URL}/api/trades/reset`, { method: "POST" });
      await fetchData();
    } catch (e) {
      alert("Reset failed: " + e);
    }
  };

  // Helper formatting
  const formatTime = (iso?: string) => {
    if (!iso) return "—";
    try {
      const d = new Date(iso);
      return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }) + " · " + d.toLocaleDateString([], { month: "short", day: "numeric" });
    } catch {
      return iso;
    }
  };

  const normalizeSym = (sym?: string) => {
    const s = (sym || "XAU/USD").toUpperCase();
    return s.includes("BTC") ? "BTC/USD" : "XAU/USD";
  };

  const renderSymbolBadge = (sym?: string) => {
    const norm = normalizeSym(sym);
    const isBtc = norm === "BTC/USD";
    return (
      <span
        className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold font-mono border whitespace-nowrap ${
          isBtc
            ? "bg-orange-500/15 text-orange-300 border-orange-500/40"
            : "bg-amber-500/15 text-amber-300 border-amber-500/40"
        }`}
      >
        {isBtc ? "BTC/USD" : "XAU/USD"}
      </span>
    );
  };

  const filteredSignalsHistory = signalsHistory.filter(
    (s) => symbolFilter === "ALL" || normalizeSym(s.symbol) === symbolFilter
  );
  const filteredTradeHistory = tradeHistory.filter(
    (t) => symbolFilter === "ALL" || normalizeSym(t.symbol) === symbolFilter
  );
  const filteredAnalysisHistory = analysisHistory.filter(
    (a) => symbolFilter === "ALL" || normalizeSym(a.symbol) === symbolFilter
  );

  // Switch the Analysis dashboard cards to the selected symbol (ALL / XAU/USD / BTC/USD)
  const displayedAnalysis: LatestAnalysis | null =
    symbolFilter === "ALL"
      ? latestAnalysis
      : (filteredAnalysisHistory[0] as unknown as LatestAnalysis) ||
        (latestAnalysis && normalizeSym(latestAnalysis.symbol) === symbolFilter
          ? latestAnalysis
          : null);

  // KPI Calculations (respects active symbol filter)
  const totalTrades = filteredTradeHistory.length;
  const winTrades = filteredTradeHistory.filter((t) => (t.final_pnl_points ?? t.pnl_points ?? 0) > 0).length;
  const winRate = totalTrades > 0 ? ((winTrades / totalTrades) * 100).toFixed(1) : "0.0";
  const totalPnlPoints = filteredTradeHistory.reduce((acc, t) => acc + (t.final_pnl_points ?? t.pnl_points ?? 0), 0);

  return (
    <div id="trades" className="mt-6 w-full rounded-xl border border-(--card-border) bg-(--card-bg) shadow-lg overflow-hidden text-(--card-text)">
      {/* 1. COMPONENT HEADER & TABS BAR */}
      <div className="flex flex-wrap items-center justify-between border-b border-(--card-border) bg-(--panel) px-4 py-3 gap-3">
        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 p-1 rounded-lg bg-(--pill-bg) border border-(--card-border)">
          <button
            type="button"
            onClick={() => setActiveTab("signals")}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${activeTab === "signals"
                ? "bg-[#2962ff] text-white shadow-sm"
                : "text-(--muted) hover:text-(--card-text)"
              }`}
          >
            <Zap size={14} className={activeTrade ? "text-amber-300 animate-pulse" : ""} />
            <span>AI Signals & Setups</span>
            {activeTrade && (
              <span className="flex h-2 w-2 relative">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("trades")}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${activeTab === "trades"
                ? "bg-[#2962ff] text-white shadow-sm"
                : "text-(--muted) hover:text-(--card-text)"
              }`}
          >
            <Wallet size={14} />
            <span>Closed Trade History</span>
            <span className="px-1.5 py-0.2 rounded-full bg-(--card-bg) text-[10px] text-(--muted) font-mono">
              {totalTrades}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("analysis")}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${activeTab === "analysis"
                ? "bg-[#2962ff] text-white shadow-sm"
                : "text-(--muted) hover:text-(--card-text)"
              }`}
          >
            <BarChart3 size={14} />
            <span>AI Multi-Timeframe Analysis</span>
          </button>
        </div>

        {/* Status Actions & Symbol Filter */}
        <div className="flex flex-wrap items-center gap-2.5 text-xs text-(--muted)">
          {/* Symbol Distribution Filter Tabs: ALL (XAU + BTC combined) / XAU/USD / BTC/USD */}
          <div className="inline-flex items-center p-0.5 rounded-lg bg-(--pill-bg) border border-(--card-border) text-[11px] font-bold">
            {(["ALL", "XAU/USD", "BTC/USD"] as const).map((sym) => {
              const isActive = symbolFilter === sym;
              const count =
                activeTab === "signals"
                  ? signalsHistory.filter((s) => sym === "ALL" || normalizeSym(s.symbol) === sym).length
                  : activeTab === "trades"
                    ? tradeHistory.filter((t) => sym === "ALL" || normalizeSym(t.symbol) === sym).length
                    : analysisHistory.filter((a) => sym === "ALL" || normalizeSym(a.symbol) === sym).length;
              return (
                <button
                  key={sym}
                  type="button"
                  onClick={() => setSymbolFilter(sym)}
                  className={`px-2.5 py-1 rounded-md transition-all cursor-pointer flex items-center gap-1.5 ${
                    isActive
                      ? sym === "BTC/USD"
                        ? "bg-orange-500/25 text-orange-300 border border-orange-500/40"
                        : sym === "XAU/USD"
                          ? "bg-amber-500/25 text-amber-300 border border-amber-500/40"
                          : "bg-[#2962ff] text-white"
                      : "text-(--muted) hover:text-(--card-text) border border-transparent"
                  }`}
                >
                  <span>{sym === "ALL" ? "All (XAU + BTC)" : sym === "XAU/USD" ? "XAU/USD" : "BTC/USD"}</span>
                  <span className="font-mono text-[10px] opacity-80">{count}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-[11px] font-medium hidden sm:inline">Live API</span>
          </div>

          {/* Clickable Firestore Sync Badge & Force Trigger */}
          <button
            type="button"
            onClick={handleForceFirestoreSync}
            disabled={isSyncingFirestore}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-mono transition-all cursor-pointer ${
              firestoreSyncError
                ? "bg-rose-950/30 border-rose-500/40 text-rose-400 hover:bg-rose-950/50"
                : firestoreSyncedTime
                ? "bg-emerald-950/20 border-emerald-500/40 text-emerald-400 hover:bg-emerald-950/40"
                : "bg-(--pill-bg) border-(--card-border) text-blue-400 hover:bg-(--panel-hover)"
            }`}
            title={
              firestoreSyncError
                ? `Firestore Error: ${firestoreSyncError}. Click to retry.`
                : firestoreSyncedTime
                ? `Firestore synchronized at ${firestoreSyncedTime}. Click to force re-sync.`
                : "Synchronizing data with Firestore. Click to force sync."
            }
          >
            <Cloud size={13} className={isSyncingFirestore ? "animate-bounce text-blue-400" : firestoreSyncError ? "text-rose-400" : "text-emerald-400"} />
            <span>
              {isSyncingFirestore
                ? "Pushing..."
                : firestoreSyncError
                ? "Sync Error (Retry)"
                : firestoreSyncedTime
                ? `Synced ${firestoreSyncedTime}`
                : "Sync to Firestore"}
            </span>
          </button>

          {lastRefreshed && (
            <span className="text-[11px] font-mono hidden md:inline">
              Refreshed: {lastRefreshed}
            </span>
          )}

          <button
            type="button"
            onClick={handleManualRefresh}
            className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-(--pill-bg) hover:bg-(--panel-hover) border border-(--card-border) text-xs font-medium transition-colors cursor-pointer"
            title="Refresh signals, analysis, and trade history"
          >
            <RefreshCw size={13} className={loading ? "animate-spin text-[#2962ff]" : ""} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      {/* Sync Error Notice Banner (if any) */}
      {firestoreSyncError && (
        <div className="mx-4 mt-3 p-3 rounded-xl bg-rose-950/30 border border-rose-500/40 text-rose-300 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
            <span>
              <strong>Firestore Sync Issue:</strong> {firestoreSyncError}
            </span>
          </div>
          <button
            type="button"
            onClick={handleForceFirestoreSync}
            className="px-2.5 py-1 rounded bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-white font-semibold text-[11px] transition-colors cursor-pointer whitespace-nowrap"
          >
            Retry Now
          </button>
        </div>
      )}

      {/* Sync Success Stats Notice (when newly pushed) */}
      {firestoreSyncStats && (firestoreSyncStats.trades > 0 || firestoreSyncStats.signals > 0 || firestoreSyncStats.analysis > 0) && (
        <div className="mx-4 mt-3 p-2.5 rounded-xl bg-emerald-950/20 border border-emerald-500/30 text-emerald-300 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
            <span>
              <strong>Pushed to Firestore:</strong> {firestoreSyncStats.trades} trades, {firestoreSyncStats.signals} signals, {firestoreSyncStats.analysis} analysis snapshots.
            </span>
          </div>
          <span className="text-[10px] text-emerald-400/80 font-mono">
            Collections updated
          </span>
        </div>
      )}

      {/* 2. TAB 1: AI SIGNALS & ACTIVE SETUPS */}
      {activeTab === "signals" && (
        <div className="p-4 sm:p-5 space-y-6">
          {/* Weekend Market Closed Banner (hidden for 24/7 BTC/USD) */}
          {marketStatus?.is_market_closed && symbolFilter !== "BTC/USD" && (
            <div className="p-3.5 rounded-xl border border-amber-500/40 bg-amber-950/20 text-amber-200 text-xs flex flex-wrap items-center justify-between gap-3 shadow-lg">
              <div className="flex items-center gap-2.5">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-400 animate-pulse shrink-0" />
                <div>
                  <strong className="text-white font-semibold">Weekend Market Closure (Saturday & Sunday):</strong>
                  <span className="ml-1 text-amber-200/90">{marketStatus.reason || "Gold market is closed. All positions are closed and technical analysis is suspended."}</span>
                </div>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 font-bold whitespace-nowrap">
                MARKET CLOSED
              </span>
            </div>
          )}

          {/* Active Live Setup Hero Card */}
          {activeTrade ? (
            <div className={`p-4 rounded-xl border relative overflow-hidden backdrop-blur-md transition-all ${activeTrade.direction === "BUY"
                ? "border-emerald-500/40 bg-emerald-950/20 shadow-emerald-950/20"
                : "border-red-500/40 bg-red-950/20 shadow-red-950/20"
              }`}>
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-(--card-border)/60">
                <div className="flex items-center gap-2.5">
                  <div className={`p-2 rounded-lg ${activeTrade.direction === "BUY" ? "bg-emerald-500/20 text-emerald-400" : "bg-red-500/20 text-red-400"}`}>
                    {activeTrade.direction === "BUY" ? <TrendingUp size={20} /> : <TrendingDown size={20} />}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-wider ${activeTrade.direction === "BUY"
                          ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40"
                          : "bg-red-500/20 text-red-400 border border-red-500/40"
                        }`}>
                        CONFIRMED {activeTrade.direction} SETUP
                      </span>
                      <span className="text-[11px] text-(--muted) font-mono">
                        ID: {activeTrade.id || "live_active"}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-white mt-0.5">
                      XAU/USD · Gold Spot Position Running
                    </h3>
                  </div>
                </div>

                {/* Unrealized PnL badge */}
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <span className="text-[10px] uppercase tracking-wider text-(--muted) block">Unrealized PnL</span>
                    <span className={`font-mono font-bold text-sm ${(activeTrade.unrealized_pnl_points ?? 0) >= 0 ? "text-emerald-400" : "text-red-400"
                      }`}>
                      {(activeTrade.unrealized_pnl_points ?? 0) >= 0 ? "+" : ""}
                      {(activeTrade.unrealized_pnl_points ?? 0).toFixed(2)} pts
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={handleResetActiveTrade}
                    className="p-1.5 rounded-lg bg-(--pill-bg) hover:bg-red-950/40 text-(--muted) hover:text-red-400 border border-(--card-border) transition-all cursor-pointer"
                    title="Emergency reset active position to flat"
                  >
                    <RotateCcw size={14} />
                  </button>
                </div>
              </div>

              {/* Price Target Metrics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-3">
                <div className="p-2.5 rounded-lg bg-(--panel)/80 border border-(--card-border)">
                  <span className="text-[10px] uppercase font-semibold text-(--muted) flex items-center gap-1">
                    <Target size={11} className="text-[#2962ff]" /> Entry Price
                  </span>
                  <span className="font-mono text-sm font-bold text-white">
                    {activeTrade.entry_price ? activeTrade.entry_price.toFixed(2) : "—"}
                  </span>
                </div>

                <div className="p-2.5 rounded-lg bg-(--panel)/80 border border-(--card-border)">
                  <span className="text-[10px] uppercase font-semibold text-(--muted) flex items-center gap-1">
                    <ShieldAlert size={11} className="text-red-400" /> Stop Loss
                  </span>
                  <span className="font-mono text-sm font-bold text-red-400">
                    {(activeTrade.sl ?? activeTrade.stop_loss) ? (activeTrade.sl ?? activeTrade.stop_loss)?.toFixed(2) : "—"}
                  </span>
                  {getSlRiskPoints(activeTrade.entry_price, activeTrade.sl ?? activeTrade.stop_loss) != null && (
                    <span className="block font-mono text-[10px] text-red-300/80">
                      Risk: {getSlRiskPoints(activeTrade.entry_price, activeTrade.sl ?? activeTrade.stop_loss)?.toFixed(2)} pts
                    </span>
                  )}
                </div>

                <div className="p-2.5 rounded-lg bg-(--panel)/80 border border-(--card-border)">
                  <span className="text-[10px] uppercase font-semibold text-(--muted) block items-center gap-1">
                    <Trophy size={11} className="text-emerald-400" /> Target TP 1
                  </span>
                  <span className="font-mono text-sm font-bold text-emerald-400">
                    {activeTrade.tp1 ? activeTrade.tp1.toFixed(2) : (activeTrade.tp ? activeTrade.tp.toFixed(2) : "—")}
                  </span>
                </div>

                <div className="p-2.5 rounded-lg bg-(--panel)/80 border border-(--card-border)">
                  <span className="text-[10px] uppercase font-semibold text-(--muted) block items-center gap-1">
                    <Trophy size={11} className="text-emerald-300" /> Target TP 2
                  </span>
                  <span className="font-mono text-sm font-bold text-emerald-300">
                    {activeTrade.tp2 ? activeTrade.tp2.toFixed(2) : "—"}
                  </span>
                </div>

                <div className="p-2.5 rounded-lg bg-(--panel)/80 border border-(--card-border)">
                  <span className="text-[10px] uppercase font-semibold text-(--muted) flex items-center gap-1">
                    <Trophy size={11} className="text-emerald-200" /> Target TP 3
                  </span>
                  <span className="font-mono text-sm font-bold text-emerald-200">
                    {activeTrade.tp3 ? activeTrade.tp3.toFixed(2) : "—"}
                  </span>
                </div>
              </div>

              {/* Confluence Reasoning */}
              {(activeTrade.reason || activeTrade.entry_reason) && (
                <div className="mt-3 text-xs text-(--muted) flex items-start gap-2 pt-2 border-t border-(--card-border)/50">
                  <Sparkles size={14} className="text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-(--card-text)">Confluence Trigger:</strong> {activeTrade.reason || activeTrade.entry_reason}
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="p-6 rounded-xl border border-dashed border-(--card-border) bg-(--panel)/40 text-center">
              <Compass size={28} className="mx-auto text-amber-400 opacity-60 mb-2" />
              <h4 className="text-sm font-semibold text-white">
                {marketStatus?.is_market_closed ? "Market Closed (Weekend)" : "No Active Open Position"}
              </h4>
              <p className="text-xs text-(--muted) mt-1 max-w-md mx-auto">
                {marketStatus?.is_market_closed
                  ? "Gold market is closed on Saturday and Sunday. All open positions have been automatically closed. Technical analysis is paused until market reopens Sunday evening."
                  : "The market guard is in WAIT mode. Technical confluence and economic news safety filters are monitoring for the next validated entry."}
              </p>
            </div>
          )}

          {/* Historical Confirmed Signals List */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Layers size={16} className="text-[#2962ff]" />
                <h3 className="text-sm font-bold text-white">Confirmed AI Signals List</h3>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-(--pill-bg) text-(--muted) border border-(--border)">
                  ORDER: DESC (NEWEST FIRST)
                </span>
                <span className="text-xs text-(--muted)">
                  {filteredSignalsHistory.length} recorded signals
                </span>
              </div>
            </div>

            {filteredSignalsHistory.length > 0 ? (
              <div className="overflow-x-auto rounded-lg border border-(--card-border)">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-(--card-border) bg-(--panel) text-(--muted)">
                      <th className="py-2.5 px-3">Time (UTC)</th>
                      <th className="py-2.5 px-3">Symbol</th>
                      <th className="py-2.5 px-3">Signal</th>
                      <th className="py-2.5 px-3">Entry Price</th>
                      <th className="py-2.5 px-3">Stop Loss</th>
                      <th className="py-2.5 px-3">Take Profit</th>
                      <th className="py-2.5 px-3">R:R Ratio</th>
                      <th className="py-2.5 px-3">Trigger Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-(--card-border)">
                    {filteredSignalsHistory.map((s, idx) => {
                      const dir = s.signal || s.setup?.direction || "WAIT";
                      const entry = s.price || s.setup?.entry_price;
                      const sl = s.stop_loss || s.setup?.stop_loss;
                      const tp = s.take_profit || s.setup?.take_profit;
                      const rr = s.setup?.risk_reward_ratio || 2.0;

                      return (
                        <tr key={s.setup_id || idx} className="hover:bg-(--panel)/60 transition-colors">
                          <td className="py-2.5 px-3 font-mono text-(--muted) whitespace-nowrap">
                            {formatTime(s.timestamp_utc)}
                          </td>
                          <td className="py-2.5 px-3">
                            {renderSymbolBadge(s.symbol)}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold ${dir === "BUY"
                                ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                                : dir === "SELL"
                                  ? "bg-red-500/15 text-red-400 border border-red-500/30"
                                  : "bg-gray-500/15 text-gray-400 border border-gray-500/30"
                              }`}>
                              {dir === "BUY" ? <ArrowUpRight size={11} /> : dir === "SELL" ? <ArrowDownRight size={11} /> : null}
                              {dir}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-mono font-bold text-white">
                            {entry ? Number(entry).toFixed(2) : "—"}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-red-400">
                            {sl ? Number(sl).toFixed(2) : "—"}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-emerald-400">
                            {tp ? Number(tp).toFixed(2) : "—"}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-(--muted)">
                            1:{rr}
                          </td>
                          <td className="py-2.5 px-3 text-(--muted) max-w-xs truncate" title={s.reason}>
                            {s.reason || "Technical indicators confluence confirmed"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-4 rounded-lg bg-(--panel)/50 border border-(--card-border) text-center text-xs text-(--muted)">
                No historical signals recorded in MongoDB yet. Signals will appear here when new technical entries are generated.
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. TAB 2: CLOSED TRADE HISTORY */}
      {activeTab === "trades" && (
        <div className="p-4 sm:p-5 space-y-6">
          {/* Performance Summary KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl border border-(--card-border) bg-(--panel)">
              <span className="text-[11px] text-(--muted) block">Total Closed Trades</span>
              <span className="text-xl font-bold font-mono text-white mt-1 block">
                {totalTrades}
              </span>
            </div>

            <div className="p-3.5 rounded-xl border border-(--card-border) bg-(--panel)">
              <span className="text-[11px] text-(--muted) block">Win Rate %</span>
              <span className={`text-xl font-bold font-mono mt-1 block ${Number(winRate) >= 50 ? "text-emerald-400" : "text-amber-400"}`}>
                {winRate}%
              </span>
              <span className="text-[10px] text-(--muted)">{winTrades} profitable trades</span>
            </div>

            <div className="p-3.5 rounded-xl border border-(--card-border) bg-(--panel)">
              <span className="text-[11px] text-(--muted) block">Net Realized Points</span>
              <span className={`text-xl font-bold font-mono mt-1 block ${totalPnlPoints >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                {totalPnlPoints >= 0 ? "+" : ""}{totalPnlPoints.toFixed(2)} pts
              </span>
            </div>

            <div className="p-3.5 rounded-xl border border-(--card-border) bg-(--panel)">
              <span className="text-[11px] text-(--muted) block">Est. PnL (0.1 Lot)</span>
              <span className={`text-xl font-bold font-mono mt-1 block ${totalPnlPoints >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                {totalPnlPoints >= 0 ? "+" : ""}${(totalPnlPoints * 10).toFixed(2)}
              </span>
            </div>
          </div>

          {/* Closed Trades History Table */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Trophy size={16} className="text-amber-400" />
                Closed Trades History Log
              </h3>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-(--pill-bg) text-(--muted) border border-(--border)">
                  ORDER: DESC (NEWEST FIRST)
                </span>
                <span className="text-xs text-(--muted)">
                  Archived from MongoDB & trade_history.jsonl
                </span>
              </div>
            </div>

            {filteredTradeHistory.length > 0 ? (
              <div className="overflow-x-auto rounded-lg border border-(--card-border)">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-(--card-border) bg-(--panel) text-(--muted)">
                      <th className="py-2.5 px-3">Ticket / ID</th>
                      <th className="py-2.5 px-3">Symbol</th>
                      <th className="py-2.5 px-3">Side</th>
                      <th className="py-2.5 px-3">Entry Price</th>
                      <th className="py-2.5 px-3">Exit Price</th>
                      <th className="py-2.5 px-3">SL / TP</th>
                      <th className="py-2.5 px-3">Realized PnL</th>
                      <th className="py-2.5 px-3">Exit Reason</th>
                      <th className="py-2.5 px-3">Exit Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-(--card-border)">
                    {filteredTradeHistory.map((t, idx) => {
                      const pnl = t.final_pnl_points ?? t.pnl_points ?? 0;
                      const isWin = pnl >= 0;

                      return (
                        <tr key={t.id || idx} className="hover:bg-(--panel)/60 transition-colors">
                          <td className="py-2.5 px-3 font-mono font-medium text-white whitespace-nowrap">
                            {t.id}
                          </td>
                          <td className="py-2.5 px-3">
                            {renderSymbolBadge(t.symbol)}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${t.direction === "BUY"
                                ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                                : "bg-red-500/15 text-red-400 border border-red-500/30"
                              }`}>
                              {t.direction}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-(--card-text)">
                            {t.entry_price ? Number(t.entry_price).toFixed(2) : "—"}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-white font-bold">
                            {t.exit_price ? Number(t.exit_price).toFixed(2) : "—"}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-(--muted)">
                            <span className="text-red-400">{(t.sl ?? t.stop_loss)?.toFixed(1)}</span> / <span className="text-emerald-400">{(t.tp ?? t.take_profit)?.toFixed(1)}</span>
                          </td>
                          <td className="py-2.5 px-3 font-mono font-bold whitespace-nowrap">
                            <span className={`inline-flex items-center gap-1 ${isWin ? "text-emerald-400" : "text-red-400"}`}>
                              {isWin ? "+" : ""}{Number(pnl).toFixed(2)} pts
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-(--muted) max-w-xs truncate" title={t.exit_reason}>
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${t.status === "CLOSED_TP"
                                ? "bg-emerald-500/10 text-emerald-300 border border-emerald-500/20"
                                : t.status === "CLOSED_SL"
                                  ? "bg-red-500/10 text-red-300 border border-red-500/20"
                                  : t.status === "CLOSED_WEEKEND"
                                    ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                                    : "bg-gray-500/10 text-gray-300"
                              }`}>
                              {t.status === "CLOSED_WEEKEND" ? "WEEKEND CLOSE" : (t.status || t.exit_reason || "CLOSED")}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-(--muted) whitespace-nowrap">
                            {formatTime(t.exit_time)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-4 rounded-lg bg-(--panel)/50 border border-(--card-border) text-center text-xs text-(--muted)">
                No closed trades recorded yet.
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. TAB 3: REAL-TIME MULTI-TIMEFRAME ANALYSIS */}
      {activeTab === "analysis" && (
        <div className="p-4 sm:p-5 space-y-6">
          {displayedAnalysis ? (
            <>
              {/* Macro & Indicators Status Row */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* 1. Macro Trend Card */}
                <div className="p-4 rounded-xl border border-(--card-border) bg-(--panel) flex flex-col justify-between">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-(--muted) tracking-wider block">
                      Macro Trend ({displayedAnalysis.multi_timeframe?.analysis_timeframe || "1H"})
                    </span>
                    <div className="flex items-center gap-2 mt-2">
                      <span className={`px-2.5 py-1 rounded text-xs font-bold uppercase tracking-wider ${displayedAnalysis.multi_timeframe?.htf_trend === "BULLISH"
                          ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40"
                          : displayedAnalysis.multi_timeframe?.htf_trend === "BEARISH"
                            ? "bg-red-500/20 text-red-400 border border-red-500/40"
                            : "bg-amber-500/20 text-amber-400 border border-amber-500/40"
                        }`}>
                        {displayedAnalysis.multi_timeframe?.htf_trend || "NEUTRAL"}
                      </span>
                      <span className="text-xs text-white font-mono font-semibold">
                        {displayedAnalysis.symbol || "XAU/USD"} @ ${Number(displayedAnalysis.current_price ?? displayedAnalysis.price ?? 0).toFixed(2)}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-(--card-border)/60 flex items-center justify-between text-xs">
                    <span className="text-(--muted)">HTF RSI 14:</span>
                    <span className="font-mono font-bold text-white">
                      {displayedAnalysis.multi_timeframe?.htf_rsi != null
                        ? displayedAnalysis.multi_timeframe.htf_rsi.toFixed(2)
                        : "—"}
                    </span>
                  </div>
                </div>

                {/* 2. Micro Entry Execution Card */}
                <div className="p-4 rounded-xl border border-(--card-border) bg-(--panel) flex flex-col justify-between">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-(--muted) tracking-wider block">
                      Execution Trigger ({displayedAnalysis.multi_timeframe?.entry_timeframe || "5MIN"})
                    </span>
                    <div className="flex items-center gap-2 mt-2">
                      <span className={`px-2.5 py-1 rounded text-xs font-bold uppercase tracking-wider ${displayedAnalysis.signal === "BUY"
                          ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40"
                          : displayedAnalysis.signal === "SELL"
                            ? "bg-red-500/20 text-red-400 border border-red-500/40"
                            : "bg-gray-500/20 text-gray-300 border border-gray-500/40"
                        }`}>
                        SIGNAL: {displayedAnalysis.signal || "WAIT"}
                      </span>
                      <span className="text-xs text-(--muted)">
                        Action: <strong className="text-white">{displayedAnalysis.action || "WAIT"}</strong>
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-(--card-border)/60 text-xs text-(--muted) truncate" title={displayedAnalysis.reason}>
                    {displayedAnalysis.reason || "Monitoring indicator alignment"}
                  </div>
                </div>

                {/* 3. Economic News Safety Card */}
                <div className="p-4 rounded-xl border border-(--card-border) bg-(--panel) flex flex-col justify-between">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-(--muted) tracking-wider block">
                      Economic News Filter
                    </span>
                    <div className="flex items-center gap-2 mt-2">
                      <span className={`px-2.5 py-1 rounded text-xs font-bold uppercase tracking-wider ${displayedAnalysis.news_filter?.allowed
                          ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40"
                          : "bg-red-500/20 text-red-400 border border-red-500/40 animate-pulse"
                        }`}>
                        {displayedAnalysis.news_filter?.allowed ? "CLEAR FOR TRADING" : "TRADING BLOCKED"}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-(--card-border)/60 text-xs text-(--muted) truncate">
                    {displayedAnalysis.news_analysis?.market_news_note || displayedAnalysis.news_filter?.reason || "No high-impact USD events active"}
                  </div>
                </div>
              </div>

              {/* Support & Resistance Pivot Levels Table */}
              {displayedAnalysis.support_resistance && (
                <div className="p-4 rounded-xl border border-(--card-border) bg-(--panel)">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <Shield size={16} className="text-sky-400" />
                      <h4 className="text-sm font-bold text-white">Classic Support & Resistance Pivots</h4>
                    </div>
                    {displayedAnalysis.support_resistance.zone && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#2962ff]/10 text-[#93c5fd] border border-[#2962ff]/30">
                        ZONE: {displayedAnalysis.support_resistance.zone}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-7 gap-2 text-center text-xs">
                    {/* S3 */}
                    <div className="p-2 rounded-lg bg-(--pill-bg) border border-red-500/30">
                      <span className="text-[10px] font-bold text-red-400 block">S3</span>
                      <span className="font-mono font-semibold text-white">
                        {displayedAnalysis.support_resistance.classic?.s3?.toFixed(2) || "—"}
                      </span>
                    </div>

                    {/* S2 */}
                    <div className="p-2 rounded-lg bg-(--pill-bg) border border-red-500/30">
                      <span className="text-[10px] font-bold text-red-400 block">S2</span>
                      <span className="font-mono font-semibold text-white">
                        {displayedAnalysis.support_resistance.classic?.s2?.toFixed(2) || "—"}
                      </span>
                    </div>

                    {/* S1 */}
                    <div className="p-2 rounded-lg bg-(--pill-bg) border border-red-500/30">
                      <span className="text-[10px] font-bold text-red-400 block">S1</span>
                      <span className="font-mono font-semibold text-white">
                        {displayedAnalysis.support_resistance.classic?.s1?.toFixed(2) || "—"}
                      </span>
                    </div>

                    {/* Pivot */}
                    <div className="p-2 rounded-lg bg-[#2962ff]/20 border border-[#2962ff]/50">
                      <span className="text-[10px] font-bold text-[#93c5fd] block">PIVOT (P)</span>
                      <span className="font-mono font-bold text-white">
                        {displayedAnalysis.support_resistance.classic?.pivot?.toFixed(2) || displayedAnalysis.support_resistance.pivot_point?.toFixed(2) || "—"}
                      </span>
                    </div>

                    {/* R1 */}
                    <div className="p-2 rounded-lg bg-(--pill-bg) border border-emerald-500/30">
                      <span className="text-[10px] font-bold text-emerald-400 block">R1</span>
                      <span className="font-mono font-semibold text-white">
                        {displayedAnalysis.support_resistance.classic?.r1?.toFixed(2) || "—"}
                      </span>
                    </div>

                    {/* R2 */}
                    <div className="p-2 rounded-lg bg-(--pill-bg) border border-emerald-500/30">
                      <span className="text-[10px] font-bold text-emerald-400 block">R2</span>
                      <span className="font-mono font-semibold text-white">
                        {displayedAnalysis.support_resistance.classic?.r2?.toFixed(2) || "—"}
                      </span>
                    </div>

                    {/* R3 */}
                    <div className="p-2 rounded-lg bg-(--pill-bg) border border-emerald-500/30">
                      <span className="text-[10px] font-bold text-emerald-400 block">R3</span>
                      <span className="font-mono font-semibold text-white">
                        {displayedAnalysis.support_resistance.classic?.r3?.toFixed(2) || "—"}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* AI Analysis Flow: Market Data -> Python Engine -> Ollama AI -> Signal Validation -> Dashboard/Telegram */}
              <div className="p-4 rounded-xl border border-(--card-border) bg-(--panel) space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-(--card-border)">
                  <div className="flex items-center gap-2">
                    <Sparkles size={17} className="text-violet-400" />
                    <h4 className="text-sm font-bold text-white">AI Analysis Flow</h4>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-violet-500/15 text-violet-300 border border-violet-500/30">
                      {displayedAnalysis.ai_analysis?.model || "qwen3.5:4b"}
                    </span>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider w-fit ${displayedAnalysis.ai_analysis?.status === "ok"
                      ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40"
                      : displayedAnalysis.ai_analysis?.status === "disabled"
                        ? "bg-gray-500/20 text-gray-300 border border-gray-500/40"
                        : "bg-amber-500/20 text-amber-400 border border-amber-500/40"
                    }`}>
                    OLLAMA: {displayedAnalysis.ai_analysis?.status?.toUpperCase() || "PENDING"}
                  </span>
                </div>

                {/* Pipeline Stages */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px]">
                  <div className="p-2.5 rounded-lg bg-(--pill-bg) border border-sky-500/30">
                    <span className="text-[9px] uppercase font-bold text-sky-400 block">1. Market Data</span>
                    <span className="text-white font-semibold">XAU/USD OHLC</span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-(--pill-bg) border border-sky-500/30">
                    <span className="text-[9px] uppercase font-bold text-sky-400 block">2. Python Engine</span>
                    <span className="text-white font-semibold">EMA · RSI · MACD · ATR · S/R</span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-(--pill-bg) border border-violet-500/30">
                    <span className="text-[9px] uppercase font-bold text-violet-400 block">3. Ollama AI</span>
                    <span className="text-white font-semibold">{displayedAnalysis.ai_analysis?.model || "qwen3.5:4b"}</span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-(--pill-bg) border border-emerald-500/30">
                    <span className="text-[9px] uppercase font-bold text-emerald-400 block">4. Validation</span>
                    <span className="text-white font-semibold">
                      {displayedAnalysis.signal_validation?.confidence_score != null
                        ? `${displayedAnalysis.signal_validation.confidence_score}% (${displayedAnalysis.signal_validation.confidence_label})`
                        : "Confidence · SL/TP"}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-(--pill-bg) border border-emerald-500/30 col-span-2 sm:col-span-1">
                    <span className="text-[9px] uppercase font-bold text-emerald-400 block">5. Delivery</span>
                    <span className="text-white font-semibold">Dashboard · Telegram</span>
                  </div>
                </div>

                {/* Live Signal Alert Label (matches Telegram format) */}
                <div className="p-3 rounded-lg bg-(--pill-bg) border border-violet-500/30 font-mono text-xs leading-relaxed space-y-0.5">
                  <div>
                    <span className="text-(--muted)">{displayedAnalysis.symbol || "XAU/USD"} Signal: </span>
                    <strong className={
                      (displayedAnalysis.signal_validation?.validated_signal || displayedAnalysis.signal) === "BUY"
                        ? "text-emerald-400"
                        : (displayedAnalysis.signal_validation?.validated_signal || displayedAnalysis.signal) === "SELL"
                          ? "text-red-400"
                          : "text-amber-300"
                    }>
                      {displayedAnalysis.signal_validation?.validated_signal || displayedAnalysis.signal || "WAIT"}
                    </strong>
                  </div>
                  <div>
                    <span className="text-(--muted)">Price: </span>
                    <span className="text-white font-semibold">
                      {displayedAnalysis.current_price ?? displayedAnalysis.price ?? "—"}
                    </span>
                  </div>
                  {displayedAnalysis.stop_loss != null && displayedAnalysis.take_profit != null && (
                    <div>
                      <span className="text-(--muted)">SL: </span>
                      <span className="text-red-300 font-semibold">{displayedAnalysis.stop_loss}</span>
                      <span className="text-(--muted)"> | TP: </span>
                      <span className="text-emerald-300 font-semibold">{displayedAnalysis.take_profit}</span>
                    </div>
                  )}
                  <div>
                    <span className="text-(--muted)">Confidence: </span>
                    <span className="text-white font-semibold">
                      {displayedAnalysis.signal_validation?.confidence_score != null
                        ? `${displayedAnalysis.signal_validation.confidence_score}% (${displayedAnalysis.signal_validation.confidence_label || "LOW"})`
                        : "—"}
                    </span>
                  </div>
                  <div className="text-(--card-text) font-sans pt-0.5">
                    <span className="font-mono text-violet-300 font-semibold">
                      AI ({displayedAnalysis.ai_analysis?.model || "qwen3.5:4b"}):{" "}
                    </span>
                    {displayedAnalysis.ai_analysis?.commentary?.summary
                      || displayedAnalysis.ai_analysis?.reasoning
                      || displayedAnalysis.ai_analysis?.reason
                      || "Waiting for Ollama local AI analysis."}
                  </div>
                </div>

                {/* Key Indicators (EMA 50, EMA 200, RSI, MACD, ATR) */}
                {displayedAnalysis.technical_indicators && (
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                    <div className="p-2 rounded-lg bg-(--pill-bg)/60 border border-(--card-border)">
                      <span className="text-[10px] text-(--muted) block">EMA 50</span>
                      <span className="font-mono font-semibold text-white">
                        {displayedAnalysis.technical_indicators.ema50?.toFixed(2) ?? "—"}
                      </span>
                    </div>
                    <div className="p-2 rounded-lg bg-(--pill-bg)/60 border border-(--card-border)">
                      <span className="text-[10px] text-(--muted) block">EMA 200</span>
                      <span className="font-mono font-semibold text-white">
                        {displayedAnalysis.technical_indicators.ema200?.toFixed(2) ?? "—"}
                      </span>
                    </div>
                    <div className="p-2 rounded-lg bg-(--pill-bg)/60 border border-(--card-border)">
                      <span className="text-[10px] text-(--muted) block">RSI 14</span>
                      <span className="font-mono font-semibold text-white">
                        {displayedAnalysis.technical_indicators.rsi14?.toFixed(2) ?? "—"}
                      </span>
                    </div>
                    <div className="p-2 rounded-lg bg-(--pill-bg)/60 border border-(--card-border)">
                      <span className="text-[10px] text-(--muted) block">MACD Hist</span>
                      <span className={`font-mono font-semibold ${(displayedAnalysis.technical_indicators.macd?.hist ?? 0) >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                        {displayedAnalysis.technical_indicators.macd?.hist?.toFixed(3) ?? "—"}
                      </span>
                    </div>
                    <div className="p-2 rounded-lg bg-(--pill-bg)/60 border border-(--card-border)">
                      <span className="text-[10px] text-(--muted) block">ATR 14</span>
                      <span className="font-mono font-semibold text-white">
                        {displayedAnalysis.technical_indicators.atr14?.toFixed(3) ?? "—"}
                      </span>
                    </div>
                  </div>
                )}

                {/* Ollama AI Commentary & Signal Validation */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <div className="p-3 rounded-lg bg-(--pill-bg)/70 border border-violet-500/25 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-violet-300">Ollama Interpretation</span>
                      <span className="font-mono text-[10px] text-white">
                        Bias: {displayedAnalysis.ai_analysis?.ai_bias || displayedAnalysis.ai_analysis?.commentary?.suggested_view || "WAIT"}
                        {displayedAnalysis.ai_analysis?.ai_confidence != null ? ` · ${displayedAnalysis.ai_analysis.ai_confidence}%` : ""}
                      </span>
                    </div>
                    <p className="text-(--card-text) leading-relaxed">
                      {displayedAnalysis.ai_analysis?.commentary?.summary
                        || displayedAnalysis.ai_analysis?.reasoning
                        || displayedAnalysis.ai_analysis?.reason
                        || "Waiting for Ollama local AI analysis."}
                    </p>
                    {displayedAnalysis.ai_analysis?.commentary?.ema_macd_view && (
                      <p className="text-[11px] text-(--muted)">
                        <strong className="text-white">EMA/MACD: </strong>
                        {displayedAnalysis.ai_analysis.commentary.ema_macd_view}
                      </p>
                    )}
                    {displayedAnalysis.ai_analysis?.commentary?.support_resistance_view && (
                      <p className="text-[11px] text-(--muted)">
                        <strong className="text-white">S/R View: </strong>
                        {displayedAnalysis.ai_analysis.commentary.support_resistance_view}
                      </p>
                    )}
                    {displayedAnalysis.ai_analysis?.commentary?.news_impact_view && (
                      <p className="text-[11px] text-(--muted)">
                        <strong className="text-amber-300">News Impact (AI): </strong>
                        {displayedAnalysis.ai_analysis.commentary.news_impact_view}
                      </p>
                    )}
                    {displayedAnalysis.ai_analysis?.commentary?.previous_news_view && (
                      <p className="text-[11px] text-(--muted)">
                        <strong className="text-sky-300">Previous News (AI): </strong>
                        {displayedAnalysis.ai_analysis.commentary.previous_news_view}
                      </p>
                    )}
                    {(displayedAnalysis.risk_config || displayedAnalysis.ai_analysis?.risk_suggestion) && (
                      <div className="p-2 rounded bg-black/20 border border-(--card-border)/60 text-[11px] space-y-0.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-emerald-300 uppercase">
                            AI Risk Config ({displayedAnalysis.risk_config?.risk_mode || displayedAnalysis.ai_analysis?.risk_suggestion?.risk_mode || "balanced"})
                          </span>
                          <span className="font-mono text-[10px] text-white">
                            ATR×{displayedAnalysis.risk_config?.atr_multiplier ?? displayedAnalysis.ai_analysis?.risk_suggestion?.atr_stop_multiplier}
                            {" · "}R:R 1:{displayedAnalysis.risk_config?.risk_reward ?? displayedAnalysis.ai_analysis?.risk_suggestion?.risk_reward_ratio}
                            {" · "}SL {displayedAnalysis.risk_config?.min_sl_risk ?? displayedAnalysis.ai_analysis?.risk_suggestion?.min_sl_risk}–{displayedAnalysis.risk_config?.max_sl_risk ?? displayedAnalysis.ai_analysis?.risk_suggestion?.max_sl_risk}
                          </span>
                        </div>
                        {(displayedAnalysis.risk_config?.risk_reasoning || displayedAnalysis.ai_analysis?.risk_suggestion?.risk_reasoning) && (
                          <p className="text-(--muted)">
                            {displayedAnalysis.risk_config?.risk_reasoning || displayedAnalysis.ai_analysis?.risk_suggestion?.risk_reasoning}
                          </p>
                        )}
                      </div>
                    )}
                    {displayedAnalysis.ai_analysis?.commentary?.risk_notes && displayedAnalysis.ai_analysis.commentary.risk_notes.length > 0 && (
                      <ul className="list-disc list-inside text-[11px] text-(--muted) space-y-0.5 pt-1 border-t border-(--card-border)/50">
                        {displayedAnalysis.ai_analysis.commentary.risk_notes.map((note, idx) => (
                          <li key={idx}>{note}</li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="p-3 rounded-lg bg-(--pill-bg)/70 border border-emerald-500/25 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-emerald-300">Signal Validation</span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${displayedAnalysis.signal_validation?.approved
                          ? "bg-emerald-500/20 text-emerald-400"
                          : "bg-amber-500/20 text-amber-300"
                        }`}>
                        {displayedAnalysis.signal_validation?.approved ? "APPROVED" : `WAIT (${displayedAnalysis.signal_validation?.validated_signal || "PENDING"})`}
                      </span>
                    </div>
                    {displayedAnalysis.signal_validation?.risk_checks && displayedAnalysis.signal_validation.risk_checks.length > 0 ? (
                      <div className="space-y-1">
                        {displayedAnalysis.signal_validation.risk_checks.map((chk, idx) => (
                          <div key={idx} className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="text-(--muted) capitalize">{chk.check.replace(/_/g, " ")}</span>
                            <span className={chk.passed ? "text-emerald-400 font-semibold truncate" : "text-amber-300 font-semibold truncate"} title={chk.detail}>
                              {chk.passed ? "PASS" : "WARN"} · {chk.detail}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-(--muted) text-[11px]">Validation runs automatically on each analysis cycle.</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Economic High-Impact News & Event Risk Matrix */}
              <div className="p-4 rounded-xl border border-(--card-border) bg-(--panel) space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-(--card-border)">
                  <div className="flex items-center gap-2">
                    <Newspaper size={17} className="text-amber-400" />
                    <h4 className="text-sm font-bold text-white">Economic News & Event Impact Matrix</h4>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`px-2.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${displayedAnalysis.news_filter?.allowed
                        ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40"
                        : "bg-red-500/20 text-red-400 border border-red-500/40 animate-pulse"
                      }`}>
                      {displayedAnalysis.news_filter?.allowed ? "STATUS: CLEAR FOR TRADING" : "STATUS: TRADING SUSPENDED"}
                    </span>
                    {(displayedAnalysis.news_analysis?.next_event || displayedAnalysis.news_filter?.news_analysis?.next_event) && (
                      <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-(--pill-bg) text-amber-300 border border-amber-500/30">
                        Next: {(displayedAnalysis.news_analysis?.next_event || displayedAnalysis.news_filter?.news_analysis?.next_event)?.name} in {((displayedAnalysis.news_analysis?.next_event || displayedAnalysis.news_filter?.news_analysis?.next_event)?.hours_until) != null ? `${(displayedAnalysis.news_analysis?.next_event || displayedAnalysis.news_filter?.news_analysis?.next_event)?.hours_until}h` : `${(displayedAnalysis.news_analysis?.next_event || displayedAnalysis.news_filter?.news_analysis?.next_event)?.minutes_until}m`}
                      </span>
                    )}
                  </div>
                </div>

                {/* AI Market Volatility Assessment Note */}
                <div className="p-3 rounded-lg bg-(--pill-bg)/70 border border-(--card-border) text-xs text-(--card-text) leading-relaxed space-y-1.5">
                  <div>
                    <strong className="text-white">
                      AI News Volatility Note ({displayedAnalysis.ai_analysis?.model || "qwen3.5:4b"}):{" "}
                    </strong>
                    {displayedAnalysis.ai_analysis?.commentary?.news_impact_view
                      || displayedAnalysis.news_analysis?.market_news_note
                      || displayedAnalysis.news_filter?.news_analysis?.market_news_note
                      || displayedAnalysis.news_filter?.reason
                      || "No high-impact economic news window active."}
                  </div>
                  {displayedAnalysis.ai_analysis?.commentary?.previous_news_view && (
                    <div className="text-[11px] text-(--muted)">
                      <strong className="text-sky-300">Historical Comparison: </strong>
                      {displayedAnalysis.ai_analysis.commentary.previous_news_view}
                    </div>
                  )}
                </div>

                {/* Today's & Upcoming High-Impact Events Table */}
                {((displayedAnalysis.news_analysis?.todays_events && displayedAnalysis.news_analysis.todays_events.length > 0) ||
                  (displayedAnalysis.news_analysis?.upcoming_events && displayedAnalysis.news_analysis.upcoming_events.length > 0) ||
                  (displayedAnalysis.news_filter?.news_analysis?.todays_events && displayedAnalysis.news_filter.news_analysis.todays_events.length > 0) ||
                  (displayedAnalysis.news_filter?.news_analysis?.upcoming_events && displayedAnalysis.news_filter.news_analysis.upcoming_events.length > 0)) ? (
                  <div className="overflow-x-auto rounded-lg border border-(--card-border)">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-(--card-border) bg-(--pill-bg) text-(--muted) text-[10px] uppercase tracking-wider">
                          <th className="py-2.5 px-3">Time (UTC)</th>
                          <th className="py-2.5 px-3">Event Name</th>
                          <th className="py-2.5 px-3">Currency</th>
                          <th className="py-2.5 px-3">Impact</th>
                          <th className="py-2.5 px-3">Countdown / State</th>
                          <th className="py-2.5 px-3">Forecast / Previous</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-(--card-border)">
                        {(
                          displayedAnalysis.news_analysis?.todays_events ||
                          displayedAnalysis.news_filter?.news_analysis?.todays_events ||
                          displayedAnalysis.news_analysis?.upcoming_events ||
                          displayedAnalysis.news_filter?.news_analysis?.upcoming_events ||
                          []
                        ).map((evt, idx) => (
                          <tr key={idx} className="hover:bg-(--panel-hover) transition-colors">
                            <td className="py-2.5 px-3 font-mono text-(--muted) whitespace-nowrap">
                              {formatTime(evt.time)}
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-white">
                              {evt.name || evt.title}
                            </td>
                            <td className="py-2.5 px-3 font-mono font-bold text-amber-300">
                              {evt.currency || "USD"}
                            </td>
                            <td className="py-2.5 px-3">
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-red-500/15 text-red-400 border border-red-500/30">
                                HIGH
                              </span>
                            </td>
                            <td className="py-2.5 px-3 font-mono text-xs">
                              {(evt as any).minutes_until != null ? (
                                <span className={(evt as any).minutes_until <= 30 ? "text-amber-400 font-bold animate-pulse" : "text-emerald-400 font-medium"}>
                                  in {(evt as any).hours_until != null ? `${(evt as any).hours_until} hrs` : `${(evt as any).minutes_until} mins`}
                                </span>
                              ) : (
                                <span className="text-(--muted)">Scheduled Today</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-(--muted)">
                              <span>{evt.forecast || "—"}</span> / <span className="text-[#8da2bf]">{evt.previous || "—"}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="p-3 rounded-lg bg-(--pill-bg)/40 border border-(--card-border) text-center text-xs text-(--muted)">
                    No high-impact economic news events scheduled in the current window.
                  </div>
                )}
              </div>

              {/* Analysis History Snapshots Log (Ordered DESC) */}
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Activity size={16} className="text-[#2962ff]" />
                    Multi-Timeframe Analysis Snapshots
                  </h3>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-(--pill-bg) text-(--muted) border border-(--border)">
                      ORDER: DESC (NEWEST FIRST)
                    </span>
                    <span className="text-xs text-(--muted)">
                      {filteredAnalysisHistory.length} recorded snapshots
                    </span>
                  </div>
                </div>

                {filteredAnalysisHistory.length > 0 ? (
                  <div className="overflow-x-auto rounded-lg border border-(--card-border)">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-(--card-border) bg-(--panel) text-(--muted)">
                          <th className="py-2.5 px-3">Time (UTC)</th>
                          <th className="py-2.5 px-3">Symbol</th>
                          <th className="py-2.5 px-3">Current Price</th>
                          <th className="py-2.5 px-3">Macro Trend (1H)</th>
                          <th className="py-2.5 px-3">HTF RSI</th>
                          <th className="py-2.5 px-3">Signal</th>
                          <th className="py-2.5 px-3">Action</th>
                          <th className="py-2.5 px-3">Pivot (P)</th>
                          <th className="py-2.5 px-3">Rationale</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-(--card-border)">
                        {filteredAnalysisHistory.map((item, idx) => {
                          const sig = item.signal || "WAIT";
                          const trend = item.multi_timeframe?.htf_trend || "—";
                          const pivot = item.support_resistance?.classic?.pivot || item.support_resistance?.pivot_point;
                          const currentP = item.current_price ?? item.price;

                          return (
                            <tr key={item._id || idx} className="hover:bg-(--panel)/60 transition-colors">
                              <td className="py-2.5 px-3 font-mono text-(--muted) whitespace-nowrap">
                                {formatTime(item.timestamp_utc || item.created_at)}
                              </td>
                              <td className="py-2.5 px-3">
                                {renderSymbolBadge(item.symbol)}
                              </td>
                              <td className="py-2.5 px-3 font-mono font-semibold text-white whitespace-nowrap">
                                {currentP ? `$${Number(currentP).toFixed(2)}` : "—"}
                              </td>
                              <td className="py-2.5 px-3">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${trend === "BULLISH"
                                    ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                                    : trend === "BEARISH"
                                      ? "bg-red-500/15 text-red-400 border border-red-500/30"
                                      : "bg-gray-500/15 text-gray-400"
                                  }`}>
                                   {trend}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 font-mono text-white">
                                {item.multi_timeframe?.htf_rsi != null ? Number(item.multi_timeframe.htf_rsi).toFixed(1) : "—"}
                              </td>
                              <td className="py-2.5 px-3">
                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold ${sig === "BUY"
                                    ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                                    : sig === "SELL"
                                      ? "bg-red-500/15 text-red-400 border border-red-500/30"
                                      : "bg-gray-500/15 text-gray-400 border border-gray-500/30"
                                  }`}>
                                   {sig}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 font-mono text-[11px] text-(--muted)">
                                {item.action || "HOLD"}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-(--muted)">
                                {pivot ? `$${Number(pivot).toFixed(2)}` : "—"}
                              </td>
                              <td className="py-2.5 px-3 text-(--muted) max-w-64 truncate" title={item.reason}>
                                {item.reason || "—"}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="p-4 rounded-lg bg-(--panel)/50 border border-(--card-border) text-center text-xs text-(--muted)">
                    No historical analysis snapshots recorded yet.
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="p-6 rounded-lg bg-(--panel)/50 border border-(--card-border) text-center text-xs text-(--muted)">
              Analysis data loading or pending background scheduler run...
            </div>
          )}
        </div>
      )}
    </div>
  );
}
