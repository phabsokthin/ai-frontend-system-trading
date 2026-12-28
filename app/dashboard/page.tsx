"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Award,
  BarChart3,
  Bell,
  Bitcoin,
  CalendarDays,
  CheckCircle2,
  Clock,
  Compass,
  FileText,
  Newspaper,
  Percent,
  RefreshCw,
  Shield,
  ShieldAlert,
  Target,
  TrendingDown,
  TrendingUp,
  Trophy,
  Wallet,
  Zap,
} from "lucide-react";
import GoogleTranslate from "../components/GoogleTranslate";
import { formatCambodiaTime } from "../utils/dateFormat";
import { syncApiDataToFirestore } from "../composable/useCollection";
import { getSlRiskPoints } from "../utils/riskLevels";

const BACKEND_BASE_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ??
  process.env.NEXT_PUBLIC_MARKET_API_URL?.replace(/\/api\/candles\/?$/, "") ??
  "http://localhost:8000";

type TradeItem = {
  id: string;
  symbol?: string;
  side: "BUY" | "SELL";
  entry: string;
  exit: string;
  pnl_points: number;
  pnl: string;
  status: string;
  exit_time?: string;
  exit_reason?: string;
};

type NewsItem = {
  time: string;
  currency: string;
  impact: string;
  title: string;
  forecast: string;
};

type ReportData = {
  success: boolean;
  generated_at?: string;
  metrics: {
    total_trades: number;
    winning_trades: number;
    losing_trades: number;
    breakeven_trades: number;
    win_rate_pct: number;
    loss_rate_pct: number;
    total_pnl_points: number;
    total_pnl_usd: number;
    gross_profit_points: number;
    gross_loss_points: number;
    profit_factor: number;
    avg_trade_points: number;
    avg_win_points: number;
    avg_loss_points: number;
    risk_reward_ratio: number;
    largest_win_points: number;
    largest_loss_points: number;
    max_consecutive_wins: number;
    max_consecutive_losses: number;
    max_drawdown_points: number;
    direction_breakdown: {
      BUY: { count: number; wins: number; losses: number; win_rate_pct: number; pnl_points: number };
      SELL: { count: number; wins: number; losses: number; win_rate_pct: number; pnl_points: number };
    };
  };
  active_trade?: {
    id?: string;
    direction?: "BUY" | "SELL";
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
    current_price?: number;
    unrealized_pnl_points?: number;
  } | null;
  market_snapshot?: {
    symbol?: string;
    timestamp_utc?: string;
    price?: number;
    current_price?: number;
    signal?: string;
    macro_trend?: string;
    htf_rsi?: number;
    entry_signal?: string;
    action?: string;
    reason?: string;
    pivot_point?: number;
    stop_loss?: number;
    take_profit?: number;
    sl?: number;
    tp?: number;
  };
  market_status?: {
    is_market_closed?: boolean;
    market_status?: string;
    reason?: string;
    day_of_week?: string;
  };
  recent_trades: TradeItem[];
  upcoming_news: NewsItem[];
};

export default function Dashboard() {
  const [report, setReport] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [lastUpdated, setLastUpdated] = useState<string>("");
  const [currentDateStr, setCurrentDateStr] = useState<string>("");
  const [isWeekend, setIsWeekend] = useState<boolean>(false);
  const [tradeSymbolFilter, setTradeSymbolFilter] = useState<"ALL" | "XAU/USD" | "BTC/USD">("ALL");
  const [activeAssetTab, setActiveAssetTab] = useState<"gold" | "btc">("gold");
  const [btcLive, setBtcLive] = useState<{ price?: number; signal?: string; trend?: string; rsi?: number; aiSummary?: string; aiConfidence?: number; updatedAt?: string } | null>(null);

  useEffect(() => {
    setCurrentDateStr(
      new Date().toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    );
    const day = new Date().getUTCDay();
    setIsWeekend(day === 0 || day === 6);
  }, []);

  const fetchReport = useCallback(async () => {
    try {
      const res = await fetch(`${BACKEND_BASE_URL}/api/report?limit=100`);
      if (res.ok) {
        const data: ReportData = await res.json();
        setReport(data);
        setLastUpdated(new Date().toLocaleTimeString());

        // Background sync to Firestore collections
        syncApiDataToFirestore({
          activeTrade: data.active_trade,
          trades: data.recent_trades?.map((t) => ({
            id: t.id,
            direction: t.side,
            entry_price: parseFloat(t.entry.replace(/[^0-9.]/g, "")) || 0,
            exit_price: parseFloat(t.exit.replace(/[^0-9.]/g, "")) || undefined,
            pnl_points: t.pnl_points,
            status: t.status,
            exit_time: t.exit_time,
            exit_reason: t.exit_reason,
          })),
          latestAnalysis: data.market_snapshot ? {
            timestamp_utc: data.market_snapshot.timestamp_utc || data.generated_at || new Date().toISOString(),
            symbol: data.market_snapshot.symbol || "XAU/USD",
            price: data.market_snapshot.price ?? data.market_snapshot.current_price,
            current_price: data.market_snapshot.current_price ?? data.market_snapshot.price,
            signal: data.market_snapshot.signal || data.market_snapshot.entry_signal || data.market_snapshot.action,
            action: data.market_snapshot.action,
            reason: data.market_snapshot.reason || "Live market analysis",
            stop_loss: data.market_snapshot.stop_loss || data.market_snapshot.sl,
            take_profit: data.market_snapshot.take_profit || data.market_snapshot.tp,
            sl: data.market_snapshot.sl || data.market_snapshot.stop_loss,
            tp: data.market_snapshot.tp || data.market_snapshot.take_profit,
            multi_timeframe: {
              htf_trend: data.market_snapshot.macro_trend,
              htf_rsi: data.market_snapshot.htf_rsi,
              entry_signal: data.market_snapshot.entry_signal,
            },
            support_resistance: {
              pivot_point: data.market_snapshot.pivot_point,
              current_price: data.market_snapshot.current_price ?? data.market_snapshot.price,
            },
          } : undefined,
        }).catch((syncErr) => {
          console.warn("[Dashboard] Background Firestore sync notice:", syncErr);
        });
      }
    } catch (err) {
      console.warn("Failed fetching live report:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchReport();
    const interval = setInterval(fetchReport, 5000);
    return () => clearInterval(interval);
  }, [fetchReport]);

  useEffect(() => {
    const fetchBtcSnapshot = async () => {
      try {
        const [priceRes, histRes] = await Promise.all([
          fetch(`${BACKEND_BASE_URL}/api/live-price?symbol=BTC/USD`),
          fetch(`${BACKEND_BASE_URL}/api/analysis/history?limit=15`),
        ]);
        let next: { price?: number; signal?: string; trend?: string; rsi?: number; aiSummary?: string; aiConfidence?: number; updatedAt?: string } = {};
        if (priceRes.ok) {
          const d = await priceRes.json();
          next.price = d.price;
        }
        if (histRes.ok) {
          const h = await histRes.json();
          const btcRow = (h.history || []).find((row: any) =>
            String(row.symbol || "").toUpperCase().includes("BTC")
          );
          if (btcRow) {
            next.signal = btcRow.signal;
            next.trend = btcRow.multi_timeframe?.htf_trend;
            next.rsi = btcRow.multi_timeframe?.htf_rsi;
            next.aiSummary = btcRow.ai_analysis?.commentary?.summary || btcRow.ai_analysis?.reasoning || btcRow.reason;
            next.aiConfidence = btcRow.signal_validation?.confidence_score ?? btcRow.ai_analysis?.ai_confidence;
            next.updatedAt = btcRow.timestamp_utc;
          }
        }
        setBtcLive((prev) => ({ ...prev, ...next }));
      } catch {}
    };
    fetchBtcSnapshot();
    const timer = setInterval(fetchBtcSnapshot, 10000);
    return () => clearInterval(timer);
  }, []);

  const metrics = report?.metrics;
  const activeTrade = report?.active_trade;
  const market = report?.market_snapshot;
  const recentTrades = report?.recent_trades ?? [];
  const normalizeDashSym = (s?: string) => (String(s || "XAU/USD").toUpperCase().includes("BTC") ? "BTC/USD" : "XAU/USD");
  const filteredRecentTrades = recentTrades.filter(
    (t) => tradeSymbolFilter === "ALL" || normalizeDashSym(t.symbol) === tradeSymbolFilter
  );
  const upcomingNews = report?.upcoming_news ?? [];

  const totalPnlUsd = metrics?.total_pnl_usd ?? 0;
  const isNetWin = totalPnlUsd >= 0;

  return (
    <div id="overview" className="space-y-6">
      {/* 1. TOPBAR */}
      <header className="topbar">
        <div>
          <div className="breadcrumb">Workspace / Dashboard</div>
          <h1 className="flex items-center gap-2.5">
            <span>Trading Performance Dashboard</span>
            <span className="text-xs font-mono font-medium px-2 py-0.5 rounded bg-(--pill-bg) text-(--muted) border border-(--border)">
              Live Report
            </span>
          </h1>
        </div>

        <div className="topbar-actions">
          {/* Language Switcher (Google Translate) */}
          <GoogleTranslate variant="topbar" />

          <button
            type="button"
            onClick={fetchReport}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-(--panel) hover:bg-(--panel-hover) border border-(--card-border) text-xs font-medium text-white transition-all cursor-pointer"
            title="Refresh Live Report"
          >
            <RefreshCw size={13} className={loading ? "animate-spin text-[#2962ff]" : ""} />
            <span>{lastUpdated ? `Sync ${lastUpdated}` : "Syncing..."}</span>
          </button>

          <Link
            href="/chart"
            className="flex items-center gap-2 rounded-lg bg-linear-to-r from-blue-600 to-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-lg shadow-blue-500/20 hover:from-blue-500 hover:to-indigo-500 transition-all cursor-pointer"
          >
            <Activity size={15} />
            <span>Open AI Chart & Analysis</span>
            <ArrowUpRight size={15} />
          </Link>

          <div className="date-display">
            <CalendarDays size={16} />
            {currentDateStr || "—"}
          </div>
        </div>
      </header>

      {/* ASSET TABS: GOLD (XAU/USD) vs BTC/USD */}
      <div className="inline-flex items-center p-1 rounded-xl bg-(--panel) border border-(--card-border) gap-1">
        <button
          type="button"
          onClick={() => {
            setActiveAssetTab("gold");
            setTradeSymbolFilter("XAU/USD");
          }}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeAssetTab === "gold"
              ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
              : "text-(--muted) hover:text-white border border-transparent"
          }`}
        >
          <BarChart3 size={14} />
          <span>Gold (XAU/USD)</span>
          {isWeekend && (
            <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300">
              CLOSED
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveAssetTab("btc");
            setTradeSymbolFilter("BTC/USD");
          }}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeAssetTab === "btc"
              ? "bg-orange-500/20 text-orange-300 border border-orange-500/40"
              : "text-(--muted) hover:text-white border border-transparent"
          }`}
        >
          <Bitcoin size={14} />
          <span>BTC/USD</span>
          <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400">
            24/7
          </span>
        </button>
      </div>

      {/* BTC/USD TAB VIEW */}
      {activeAssetTab === "btc" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="stat-card border border-orange-500/30">
              <div className="stat-top">
                <span>BTC/USD Live Price</span>
                <div className="stat-icon text-orange-400 bg-orange-950/40">
                  <Bitcoin size={18} />
                </div>
              </div>
              <div className="stat-value font-mono text-white">
                ${btcLive?.price ? btcLive.price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "—"}
              </div>
              <div className="text-[11px] text-emerald-400">Binance Live · 24/7</div>
            </div>

            <div className="stat-card">
              <div className="stat-top">
                <span>BTC AI Signal</span>
                <div className="stat-icon text-violet-400 bg-violet-950/40">
                  <Zap size={18} />
                </div>
              </div>
              <div className={`stat-value font-mono ${btcLive?.signal === "BUY" ? "text-emerald-400" : btcLive?.signal === "SELL" ? "text-rose-400" : "text-amber-300"}`}>
                {btcLive?.signal || "WAIT"}
              </div>
              <div className="text-[11px] text-(--muted)">Confidence: {btcLive?.aiConfidence ?? "—"}%</div>
            </div>

            <div className="stat-card">
              <div className="stat-top">
                <span>HTF Trend (1H)</span>
                <div className="stat-icon text-sky-400 bg-sky-950/40">
                  <TrendingUp size={18} />
                </div>
              </div>
              <div className={`stat-value font-mono ${btcLive?.trend === "BULLISH" ? "text-emerald-400" : btcLive?.trend === "BEARISH" ? "text-rose-400" : "text-amber-300"}`}>
                {btcLive?.trend || "NEUTRAL"}
              </div>
              <div className="text-[11px] text-(--muted)">RSI: {btcLive?.rsi != null ? btcLive.rsi.toFixed(1) : "—"}</div>
            </div>

            <div className="stat-card">
              <div className="stat-top">
                <span>Quick Actions</span>
                <div className="stat-icon text-orange-400 bg-orange-950/40">
                  <Activity size={18} />
                </div>
              </div>
              <div className="flex flex-col gap-2 mt-2">
                <Link href="/btcusd" className="px-3 py-1.5 rounded-lg text-xs font-bold bg-orange-500/20 text-orange-300 border border-orange-500/40 hover:bg-orange-500/30 flex items-center justify-between">
                  <span>Open BTC Chart</span>
                  <ArrowUpRight size={13} />
                </Link>
                <Link href="/btc-news" className="px-3 py-1.5 rounded-lg text-xs font-bold bg-(--pill-bg) text-white border border-(--card-border) hover:bg-(--panel-hover) flex items-center justify-between">
                  <span>Open BTC News</span>
                  <Newspaper size={13} />
                </Link>
              </div>
            </div>
          </div>

          <div className="p-4 rounded-xl border border-violet-500/30 bg-(--panel) space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-violet-300">Latest BTC/USD AI Analysis (qwen3.5:4b)</span>
              <span className="text-[10px] font-mono text-(--muted)">
                {btcLive?.updatedAt ? new Date(btcLive.updatedAt).toLocaleString() : "Auto every 5m"}
              </span>
            </div>
            <p className="text-xs text-(--card-text) leading-relaxed">
              {btcLive?.aiSummary || "Waiting for the next 5-minute BTC/USD analysis snapshot from MongoDB."}
            </p>
          </div>
        </div>
      )}

      {/* GOLD TAB ONLY: Weekend banner, Gold KPIs, Gold Performance Report, Gold Live Status & Setup */}
      {activeAssetTab === "gold" && (
        <>
      {/* GOLD TAB: Weekend Market Closed Banner */}
      {(report?.market_status?.is_market_closed || isWeekend) && (
        <div className="p-4 rounded-xl border border-amber-500/40 bg-amber-950/20 text-amber-200 text-xs flex flex-wrap items-center justify-between gap-3 shadow-lg">
          <div className="flex items-center gap-2.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400 animate-pulse shrink-0" />
            <div>
              <strong className="text-white font-semibold">Weekend Market Closure (Saturday & Sunday):</strong>
              <span className="ml-1 text-amber-200/90">{report?.market_status?.reason || "Gold (XAU/USD) market is closed. All positions are closed and technical analysis is suspended until market opens Sunday evening."}</span>
            </div>
          </div>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 font-bold whitespace-nowrap">
            MARKET CLOSED
          </span>
        </div>
      )}

      {/* 2. STATS KPI GRID (LIVE REPORT METRICS) */}
      <div className="stats-grid">
        {/* KPI 1: Realized Net PnL */}
        <div className="stat-card">
          <div className="stat-top">
            <span>Total Realized PnL</span>
            <div className={`stat-icon ${isNetWin ? "text-emerald-400 bg-emerald-950/40" : "text-red-400 bg-red-950/40"}`}>
              <Wallet size={18} />
            </div>
          </div>
          <div className={`stat-value font-mono ${isNetWin ? "text-emerald-400" : "text-red-400"}`}>
            {isNetWin ? "+" : ""}${totalPnlUsd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className={`stat-change font-semibold ${isNetWin ? "text-emerald-400" : "text-red-400"}`}>
            <span>
              {isNetWin ? "+" : ""}{metrics?.total_pnl_points?.toFixed(2) ?? "0.00"} pts net gold
            </span>
          </div>
        </div>

        {/* KPI 2: AI Win Rate */}
        <div className="stat-card">
          <div className="stat-top">
            <span>AI Confluence Win Rate</span>
            <div className="stat-icon text-sky-400 bg-sky-950/40">
              <CheckCircle2 size={18} />
            </div>
          </div>
          <div className="stat-value font-mono text-white">
            {metrics?.win_rate_pct != null ? `${metrics.win_rate_pct}%` : "—"}
          </div>
          <div className="stat-change text-[#8da2bf]">
            <span>
              {metrics ? `${metrics.winning_trades} wins of ${metrics.total_trades} closed trades` : "Analyzing closed trades"}
            </span>
          </div>
        </div>

        {/* KPI 3: Profit Factor & Risk-Reward */}
        <div className="stat-card">
          <div className="stat-top">
            <span>Profit Factor</span>
            <div className="stat-icon text-amber-400 bg-amber-950/40">
              <Award size={18} />
            </div>
          </div>
          <div className="stat-value font-mono text-amber-400">
            {metrics?.profit_factor ? `${metrics.profit_factor}` : "1.00"}
          </div>
          <div className="stat-change text-[#8da2bf]">
            <span>
              R:R Ratio {metrics?.risk_reward_ratio ? `1:${metrics.risk_reward_ratio}` : "1:2.0"}
            </span>
          </div>
        </div>

        {/* KPI 4: Active Running Position */}
        <div className="stat-card">
          <div className="stat-top">
            <span>Active Position</span>
            <div className={`stat-icon ${activeTrade ? "text-amber-400 bg-amber-950/40" : "text-(--muted) bg-(--panel)"}`}>
              <Zap size={18} />
            </div>
          </div>
          <div className="stat-value font-mono text-white">
            {activeTrade ? (
              <span className={activeTrade.direction === "BUY" ? "text-emerald-400" : "text-red-400"}>
                {activeTrade.direction} @ {activeTrade.entry_price?.toFixed(2)}
              </span>
            ) : (
              <span className="text-(--muted) text-lg">
                {(report?.market_status?.is_market_closed || isWeekend) ? "CLOSED (WEEKEND)" : "FLAT (WAIT)"}
              </span>
            )}
          </div>
          <div className="stat-change text-[#8da2bf]">
            {activeTrade ? (
              <span>Target TP: {(activeTrade.tp2 ?? activeTrade.take_profit ?? activeTrade.tp)?.toFixed(2) || "—"}</span>
            ) : (
              <span>{(report?.market_status?.is_market_closed || isWeekend) ? "All positions closed for weekend" : "Scanning multi-timeframe confluence"}</span>
            )}
          </div>
        </div>
      </div>

      {/* 3. DEDICATED REPORT SUMMARY BANNER (FULL ANALYTICS BREAKDOWN) */}
      <div className="panel p-5 rounded-xl border border-(--card-border) bg-(--panel)">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-(--card-border)">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-[#2962ff]/10 text-[#2962ff] border border-[#2962ff]/20">
              <FileText size={20} />
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                Trading Performance & Risk Report
              </h2>
              <p className="text-xs text-(--muted)">
                Statistical evaluation generated across {metrics?.total_trades || 0} executed XAU/USD setups
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/history"
              className="px-3 py-1.5 rounded-lg bg-(--pill-bg) hover:bg-(--panel-hover) border border-(--card-border) text-xs font-semibold text-white transition-all flex items-center gap-1.5"
            >
              <Trophy size={14} className="text-amber-400" />
              <span>Full Trade Ledger</span>
            </Link>
          </div>
        </div>

        {/* Analytics Breakdown Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-4">
          <div className="p-3 rounded-lg bg-(--pill-bg)/60 border border-(--card-border)">
            <span className="text-[10px] uppercase font-bold text-(--muted) block">Gross Profit</span>
            <span className="font-mono text-sm font-bold text-emerald-400">
              +{metrics?.gross_profit_points?.toFixed(2) || "0.00"} pts
            </span>
          </div>

          <div className="p-3 rounded-lg bg-(--pill-bg)/60 border border-(--card-border)">
            <span className="text-[10px] uppercase font-bold text-(--muted) block">Gross Loss</span>
            <span className="font-mono text-sm font-bold text-red-400">
              -{metrics?.gross_loss_points?.toFixed(2) || "0.00"} pts
            </span>
          </div>

          <div className="p-3 rounded-lg bg-(--pill-bg)/60 border border-(--card-border)">
            <span className="text-[10px] uppercase font-bold text-(--muted) block">Max Drawdown</span>
            <span className="font-mono text-sm font-bold text-amber-400">
              {metrics?.max_drawdown_points ? `-${metrics.max_drawdown_points.toFixed(2)} pts` : "0.00 pts"}
            </span>
          </div>

          <div className="p-3 rounded-lg bg-(--pill-bg)/60 border border-(--card-border)">
            <span className="text-[10px] uppercase font-bold text-(--muted) block">Avg Win / Loss</span>
            <span className="font-mono text-xs font-bold text-white">
              +{metrics?.avg_win_points?.toFixed(1) || "0.0"} / -{metrics?.avg_loss_points?.toFixed(1) || "0.0"}
            </span>
          </div>

          <div className="p-3 rounded-lg bg-(--pill-bg)/60 border border-(--card-border)">
            <span className="text-[10px] uppercase font-bold text-(--muted) block">Largest Win</span>
            <span className="font-mono text-sm font-bold text-emerald-400">
              +{metrics?.largest_win_points?.toFixed(2) || "0.00"} pts
            </span>
          </div>

          <div className="p-3 rounded-lg bg-(--pill-bg)/60 border border-(--card-border)">
            <span className="text-[10px] uppercase font-bold text-(--muted) block">Max Win Streak</span>
            <span className="font-mono text-sm font-bold text-white">
              {metrics?.max_consecutive_wins || 0} consecutive
            </span>
          </div>
        </div>
      </div>

      {/* 4. ASSET DISTRIBUTION: GOLD (XAU/USD) vs BITCOIN (BTC/USD) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl border border-amber-500/30 bg-(--panel) flex items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded text-[10px] font-bold font-mono bg-amber-500/15 text-amber-300 border border-amber-500/40">
                XAU/USD
              </span>
              <span className="text-xs font-bold text-white">Gold Spot</span>
              {isWeekend && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 font-bold">
                  CLOSED
                </span>
              )}
            </div>
            <div className="text-xl font-black font-mono text-white">
              ${market?.price ? market.price.toFixed(2) : "—"}
            </div>
            <div className="text-[11px] text-(--muted)">
              Trend: <strong className="text-white">{market?.macro_trend || "NEUTRAL"}</strong> · Signal:{" "}
              <strong className="text-amber-300">{market?.signal || "WAIT"}</strong>
            </div>
          </div>
          <Link
            href="/chart"
            className="px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 flex items-center gap-1"
          >
            Gold Chart <ArrowUpRight size={13} />
          </Link>
        </div>

        <div className="p-4 rounded-xl border border-orange-500/30 bg-(--panel) flex items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded text-[10px] font-bold font-mono bg-orange-500/15 text-orange-300 border border-orange-500/40 flex items-center gap-1">
                <Bitcoin size={11} /> BTC/USD
              </span>
              <span className="text-xs font-bold text-white">Bitcoin</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 font-bold">
                24/7 LIVE
              </span>
            </div>
            <div className="text-xl font-black font-mono text-white">
              ${btcLive?.price ? btcLive.price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "—"}
            </div>
            <div className="text-[11px] text-(--muted)">
              Feed: <strong className="text-white">Binance Live</strong> · AI: <strong className="text-orange-300">qwen3.5:4b</strong>
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Link
              href="/btcusd"
              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-orange-500/15 text-orange-300 border border-orange-500/30 hover:bg-orange-500/25 flex items-center gap-1 justify-center"
            >
              BTC Chart <ArrowUpRight size={13} />
            </Link>
            <Link
              href="/btc-news"
              className="px-3 py-1 rounded-lg text-[11px] font-bold bg-(--pill-bg) text-(--muted) border border-(--card-border) hover:text-white flex items-center gap-1 justify-center"
            >
              BTC News <Newspaper size={11} />
            </Link>
          </div>
        </div>
      </div>

      {/* 4. CONTENT GRID: MARKET OVERVIEW & SIGNAL CONFLUENCE */}
      <div className="content-grid">
        {/* Left Panel: Gold Spot XAU/USD Overview Banner */}
        <div className="panel flex flex-col justify-between">
          <div>
            <div className="section-title">
              <div className="section-heading">
                <BarChart3 size={18} />
                <h2>Gold Spot (XAU/USD) Live Status</h2>
              </div>
              <Link
                href="/chart"
                className="section-action flex items-center gap-1 hover:underline text-[#65b7ff]"
              >
                <span>Full Chart</span>
                <ArrowUpRight size={13} />
              </Link>
            </div>

            <div className="price-summary">
              <div>
                <span className="eyebrow">SPOT COMMODITY</span>
                <div className="large-price font-mono text-white">
                  ${market?.price ? market.price.toFixed(2) : "4,183.21"}
                </div>
              </div>
              <div className={`price-badge font-mono font-bold ${(market?.macro_trend === "BULLISH")
                  ? "bg-emerald-950/50 border border-emerald-500/30 text-emerald-400"
                  : "bg-red-950/50 border border-red-500/30 text-red-400"
                }`}>
                {market?.macro_trend || "BULLISH"} HTF (1H)
              </div>
            </div>

            <p className="mt-4 text-xs text-[#8da2bf] leading-relaxed">
              Higher timeframe (1H) trend is currently <strong>{market?.macro_trend || "BULLISH"}</strong> (RSI: {market?.htf_rsi ? market.htf_rsi.toFixed(1) : "63.4"}). Execution timeframe (5min) is aligned with technical confluence and Pivot Point P = {market?.pivot_point ? market.pivot_point.toFixed(2) : "4,169.80"}.
            </p>
          </div>

          <div className="mt-6 p-4 rounded-xl border border-(--card-border) bg-(--pill-bg) flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#2962ff]/10 border border-[#2962ff]/30 flex items-center justify-center text-[#2962ff]">
                <Activity size={20} />
              </div>
              <div>
                <strong className="block text-sm text-white">Interactive Candlestick & RSI</strong>
                <p className="text-xs text-[#787b86] mt-0.5">
                  Automated signal detection with MT5 execution bridge
                </p>
              </div>
            </div>

            <Link
              href="/chart"
              className="px-4 py-2 rounded-lg bg-[#2962ff] hover:bg-[#1e4bd8] text-white text-xs font-semibold shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <span>Go to AI Analysis Chart</span>
              <ArrowUpRight size={14} />
            </Link>
          </div>
        </div>

        {/* Right Panel: Confirmed AI Trade Setup Card (Live from Report) */}
        <div className="panel">
          <div className="section-title">
            <div className="section-heading">
              <Zap size={18} className="text-amber-400" />
              <h2>Confirmed AI Signal Setup</h2>
            </div>
            <span className={`status-pill ${activeTrade
                ? "bg-emerald-950 border border-emerald-500/40 text-emerald-400"
                : "bg-gray-800 border border-gray-600 text-gray-400"
              }`}>
              {activeTrade ? "ACTIVE RUNNING" : "WAIT (FLAT)"}
            </span>
          </div>

          {activeTrade ? (
            <>
              <div className={`signal-banner ${activeTrade.direction === "BUY"
                  ? "bg-emerald-950/30 border border-emerald-500/30"
                  : "bg-red-950/30 border border-red-500/30"
                }`}>
                <div className={`signal-symbol ${activeTrade.direction === "BUY" ? "bg-emerald-900/50 text-emerald-300" : "bg-red-900/50 text-red-300"
                  }`}>
                  {activeTrade.direction === "BUY" ? <TrendingUp size={20} /> : <TrendingDown size={20} />}
                </div>
                <div>
                  <span className={`font-bold uppercase tracking-wider text-[10px] ${activeTrade.direction === "BUY" ? "text-emerald-400" : "text-red-400"
                    }`}>
                    CONFLUENCE {activeTrade.direction}
                  </span>
                  <h3 className="text-white font-bold">{activeTrade.direction} Gold Spot (XAU/USD)</h3>
                  <p className="text-xs text-[#9aa9bd] truncate max-w-xs">
                    {activeTrade.reason || activeTrade.entry_reason || "Multi-timeframe confluence confirmed"}
                  </p>
                </div>
              </div>

              <div className="signal-price">
                <div>
                  <span>ENTRY LEVEL</span>
                  <strong className="font-mono text-white text-base">
                    {activeTrade.entry_price ? activeTrade.entry_price.toFixed(2) : "—"}
                  </strong>
                </div>
                <div>
                  <span>STOP LOSS (SL)</span>
                  <strong className="font-mono text-red-400 text-base">
                    {(activeTrade.sl ?? activeTrade.stop_loss)?.toFixed(2) || "—"}
                    {getSlRiskPoints(activeTrade.entry_price, activeTrade.sl ?? activeTrade.stop_loss) != null && (
                      <span className="ml-1.5 text-[11px] font-normal text-red-300/80">
                        ({getSlRiskPoints(activeTrade.entry_price, activeTrade.sl ?? activeTrade.stop_loss)?.toFixed(1)} pts)
                      </span>
                    )}
                  </strong>
                </div>
              </div>

              <div className="risk-levels space-y-2 mt-3">
                <div className="risk-row">
                  <span>
                    <Trophy size={14} className="text-emerald-400" />
                    <span>Take Profit 1</span>
                  </span>
                  <strong className="font-mono text-emerald-400">
                    {activeTrade.tp1 ? activeTrade.tp1.toFixed(2) : (activeTrade.tp ? activeTrade.tp.toFixed(2) : "—")}
                  </strong>
                </div>
                <div className="risk-row">
                  <span>
                    <Trophy size={14} className="text-emerald-300" />
                    <span>Take Profit 2</span>
                  </span>
                  <strong className="font-mono text-emerald-300">
                    {activeTrade.tp2 ? activeTrade.tp2.toFixed(2) : "—"}
                  </strong>
                </div>
                <div className="risk-row">
                  <span>
                    <Trophy size={14} className="text-emerald-200" />
                    <span>Take Profit 3</span>
                  </span>
                  <strong className="font-mono text-emerald-200">
                    {activeTrade.tp3 ? activeTrade.tp3.toFixed(2) : "—"}
                  </strong>
                </div>
              </div>
            </>
          ) : (
            <div className="p-8 text-center flex flex-col items-center justify-center space-y-2 text-(--muted)">
              <Compass size={32} className="opacity-40 text-[#2962ff]" />
              <strong className="text-sm text-white">No Position Currently Active</strong>
              <p className="text-xs max-w-xs text-[#787b86]">
                The AI scheduler is scanning for high-probability confluence on XAU/USD. Next trade entry will appear here automatically.
              </p>
            </div>
          )}
        </div>
      </div>
        </>
      )}

      {/* 5. BOTTOM GRID: RECENT REPORT TRADES & ECONOMIC CALENDAR */}
      <div className="bottom-grid">
        {/* Recent Trades Table (Live from Report) */}
        <div className="panel">
          <div className="section-title flex-wrap gap-2">
            <div className="section-heading">
              <Wallet size={18} />
              <h2>Recent Closed Trades (Report)</h2>
            </div>
            <div className="flex items-center gap-2">
              <div className="inline-flex items-center p-0.5 rounded-lg bg-(--pill-bg) border border-(--card-border) text-[10px] font-bold">
                {(["ALL", "XAU/USD", "BTC/USD"] as const).map((sym) => (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => setTradeSymbolFilter(sym)}
                    className={`px-2 py-0.5 rounded cursor-pointer transition-all ${
                      tradeSymbolFilter === sym
                        ? sym === "BTC/USD"
                          ? "bg-orange-500/25 text-orange-300"
                          : sym === "XAU/USD"
                            ? "bg-amber-500/25 text-amber-300"
                            : "bg-[#2962ff] text-white"
                        : "text-(--muted) hover:text-white"
                    }`}
                  >
                    {sym === "ALL" ? "All" : sym === "XAU/USD" ? "Gold" : "BTC"}
                  </button>
                ))}
              </div>
              <Link href="/history" className="section-action hover:underline text-[#65b7ff]">
                View All History
              </Link>
            </div>
          </div>

          <div className="table-wrap overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#2a2e39] text-[#7586a0]">
                  <th className="py-2.5 px-3">Ticket</th>
                  <th className="py-2.5 px-3">Symbol</th>
                  <th className="py-2.5 px-3">Side</th>
                  <th className="py-2.5 px-3">Entry</th>
                  <th className="py-2.5 px-3">Exit</th>
                  <th className="py-2.5 px-3 text-right">Profit / Loss</th>
                  <th className="py-2.5 px-3 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2a2e39]">
                {filteredRecentTrades.length > 0 ? (
                  filteredRecentTrades.map((t) => {
                    const sym = normalizeDashSym(t.symbol);
                    return (
                    <tr key={t.id} className="hover:bg-[#1e222d]/50 transition-colors">
                      <td className="py-2.5 px-3 font-mono font-medium text-white whitespace-nowrap">
                        {t.id}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold font-mono border ${
                            sym === "BTC/USD"
                              ? "bg-orange-500/15 text-orange-300 border-orange-500/40"
                              : "bg-amber-500/15 text-amber-300 border-amber-500/40"
                          }`}
                        >
                          {sym}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${t.side === "BUY"
                              ? "bg-emerald-950/70 border border-emerald-500/30 text-emerald-400"
                              : "bg-red-950/70 border border-red-500/30 text-red-400"
                            }`}
                        >
                          {t.side}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[#d1d4dc]">{t.entry}</td>
                      <td className="py-2.5 px-3 font-mono text-[#d1d4dc]">{t.exit}</td>
                      <td
                        className={`py-2.5 px-3 font-mono font-bold text-right ${t.pnl_points >= 0 ? "text-emerald-400" : "text-red-400"
                          }`}
                      >
                        {t.pnl} ({t.pnl_points > 0 ? "+" : ""}{t.pnl_points.toFixed(1)} pts)
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#1e222d] text-[#8da2bf]">
                          {t.status}
                        </span>
                      </td>
                    </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={7} className="py-4 text-center text-xs text-(--muted)">
                      No closed trades in report ledger for {tradeSymbolFilter}.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Economic News Calendar (Live from Report) */}
        <div className="panel">
          <div className="section-title">
            <div className="section-heading">
              <Newspaper size={18} />
              <h2>Upcoming High-Impact News</h2>
            </div>
            <span className="eyebrow">USD IMPACT</span>
          </div>

          <div className="space-y-3">
            {upcomingNews.length > 0 ? (
              upcomingNews.map((n, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-lg border border-[#2a2e39] bg-[#1e222d] flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="p-1.5 rounded bg-amber-500/10 text-amber-400">
                      <Clock size={16} />
                    </div>
                    <div>
                      <strong className="block text-xs text-white">{n.title}</strong>
                      <span className="text-[10px] text-[#787b86]">
                        {n.currency} · {n.forecast}
                      </span>
                    </div>
                  </div>

                  <div className="text-right flex flex-col items-end gap-1">
                    <span className="font-mono text-xs font-bold text-amber-400">{formatCambodiaTime(n.time)}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${n.impact === "HIGH"
                          ? "bg-red-950/70 text-red-400 border border-red-500/30"
                          : "bg-amber-950/70 text-amber-400 border border-amber-500/30"
                        }`}
                    >
                      {n.impact}
                    </span>
                  </div>
                </div>
              ))
            ) : (
              <div className="p-4 rounded-lg bg-(--panel)/50 border border-(--card-border) text-center text-xs text-(--muted)">
                No high-impact events blocking active trading.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}