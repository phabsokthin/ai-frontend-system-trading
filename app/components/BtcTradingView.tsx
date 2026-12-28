"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  CandlestickSeries,
  ColorType,
  createChart,
  LineSeries,
  type CandlestickData,
  type IChartApi,
  type ISeriesApi,
  type LineData,
  type UTCTimestamp,
} from "lightweight-charts";
import {
  Activity,
  Bitcoin,
  RefreshCw,
  Shield,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { useTheme } from "../context/ThemeContext";

const BACKEND_BASE_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ??
  process.env.NEXT_PUBLIC_MARKET_API_URL?.replace(/\/api\/candles\/?$/, "") ??
  "http://localhost:8000";

type Candle = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  ema9?: number | null;
  ema21?: number | null;
  ema50?: number | null;
  ema200?: number | null;
  rsi?: number | null;
  atr?: number | null;
  macd?: number | null;
  macd_signal?: number | null;
  macd_hist?: number | null;
};

type BtcAnalysis = {
  timestamp_utc?: string;
  symbol?: string;
  price?: number;
  signal?: string;
  reason?: string;
  take_profit?: number | null;
  stop_loss?: number | null;
  technical_indicators?: {
    ema9?: number;
    ema21?: number;
    ema50?: number;
    ema200?: number;
    rsi14?: number;
    atr14?: number;
    macd?: { macd?: number; signal?: number; hist?: number };
  };
  support_resistance?: {
    pivot_point?: number;
    nearest_support?: number;
    nearest_resistance?: number;
    zone?: string;
    classic?: Record<string, number>;
  };
  multi_timeframe?: {
    analysis_timeframe?: string;
    h4_trend?: string;
    htf_trend?: string;
    m15_trend?: string;
    entry_timeframe?: string;
  };
  ai_analysis?: {
    status?: string;
    model?: string;
    ai_bias?: string;
    ai_confidence?: number;
    reasoning?: string;
    reason?: string;
    commentary?: {
      trend?: string;
      summary?: string;
      ema_macd_view?: string;
      support_resistance_view?: string;
      news_impact_view?: string;
      risk_notes?: string[];
      suggested_view?: string;
    } | null;
  };
  risk_config?: {
    risk_mode?: string;
    atr_multiplier?: number;
    risk_reward?: number;
    min_sl_risk?: number;
    max_sl_risk?: number;
    risk_reasoning?: string;
  };
  signal_validation?: {
    approved?: boolean;
    validated_signal?: string;
    confidence_score?: number;
    confidence_label?: string;
    risk_checks?: Array<{ check: string; passed: boolean; detail: string }>;
  };
};

const INTERVALS = ["5min", "15min", "1h", "4h", "1day"] as const;

const INTERVAL_SECONDS: Record<string, number> = {
  "5min": 300,
  "15min": 900,
  "1h": 3600,
  "4h": 14400,
  "1day": 86400,
};

export default function BtcTradingView() {
  const { theme } = useTheme();
  const isDark = theme === "dark";

  const [interval, setIntervalValue] = useState<string>("5min");
  const [candles, setCandles] = useState<Candle[]>([]);
  const [livePrice, setLivePrice] = useState<number | null>(null);
  const [countdown, setCountdown] = useState<string>("--:--");
  const [wsStatus, setWsStatus] = useState<"connecting" | "connected" | "disconnected">("connecting");
  const [loadingChart, setLoadingChart] = useState<boolean>(true);
  const [chartError, setChartError] = useState<string>("");

  const [analysis, setAnalysis] = useState<BtcAnalysis | null>(null);
  const [loadingAnalysis, setLoadingAnalysis] = useState<boolean>(false);
  const [analysisError, setAnalysisError] = useState<string>("");

  const chartContainerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const ema9SeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const ema50SeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const lastCandleRef = useRef<Candle | null>(null);
  const intervalRef = useRef<string>("5min");

  useEffect(() => {
    intervalRef.current = interval;
  }, [interval]);

  const fetchCandles = useCallback(async () => {
    setLoadingChart(true);
    setChartError("");
    try {
      const params = new URLSearchParams({
        symbol: "BTC/USD",
        interval,
        limit: "120",
        include_indicators: "true",
      });
      const res = await fetch(`${BACKEND_BASE_URL}/api/candles?${params}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || `Failed to load BTC/USD candles (${res.status})`);
      }
      const data = await res.json();
      const rows: Candle[] = Array.isArray(data.candles) ? data.candles : [];
      setCandles(rows);
      if (typeof data.current_price === "number") {
        setLivePrice(data.current_price);
      } else if (rows.length > 0) {
        setLivePrice(rows[rows.length - 1].close);
      }
    } catch (e) {
      setChartError(e instanceof Error ? e.message : "Failed to load BTC/USD candles");
    } finally {
      setLoadingChart(false);
    }
  }, [interval]);

  const fetchLivePrice = useCallback(async () => {
    try {
      const res = await fetch(`${BACKEND_BASE_URL}/api/live-price?symbol=BTC/USD`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        if (typeof data.price === "number") {
          setLivePrice(data.price);
        }
      }
    } catch {
      // Ignore transient poll errors
    }
  }, []);

  const runAnalysis = useCallback(async () => {
    setLoadingAnalysis(true);
    setAnalysisError("");
    try {
      const entryTf = interval === "15min" ? "15min" : "5min";
      const htf = interval === "4h" || interval === "1day" ? interval : "1h";
      const res = await fetch(
        `${BACKEND_BASE_URL}/api/analysis/btc?entry_timeframe=${entryTf}&analysis_timeframe=${htf}`,
        { cache: "no-store" }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || `BTC/USD analysis failed (${res.status})`);
      }
      const data: BtcAnalysis = await res.json();
      setAnalysis(data);
      if (typeof data.price === "number") {
        setLivePrice(data.price);
      }
    } catch (e) {
      setAnalysisError(e instanceof Error ? e.message : "BTC/USD AI analysis failed");
    } finally {
      setLoadingAnalysis(false);
    }
  }, [interval]);

  useEffect(() => {
    fetchCandles();
  }, [fetchCandles]);

  useEffect(() => {
    fetchLivePrice();
    const timer = window.setInterval(fetchLivePrice, 10000);
    return () => window.clearInterval(timer);
  }, [fetchLivePrice]);

  // Real-time WebSocket stream (Binance sub-second ticks with backend /ws/live fallback)
  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let unmounted = false;
    let useFallback = false;

    const wsBase = BACKEND_BASE_URL.replace(/^http/, "ws");

    const applyLiveTick = (price: number, tsSeconds: number) => {
      if (!Number.isFinite(price) || price <= 0) return;
      setLivePrice(price);

      const series = candleSeriesRef.current;
      const prev = lastCandleRef.current;
      if (series && prev) {
        const step = INTERVAL_SECONDS[intervalRef.current] ?? 300;
        const bucket = Math.floor(tsSeconds / step) * step;

        let updated: Candle;
        if (bucket > Number(prev.time)) {
          updated = {
            time: bucket,
            open: prev.close,
            high: Math.max(prev.close, price),
            low: Math.min(prev.close, price),
            close: price,
          };
        } else {
          updated = {
            ...prev,
            high: Math.max(prev.high, price),
            low: Math.min(prev.low, price),
            close: price,
          };
        }

        lastCandleRef.current = updated;
        series.update({
          time: Number(updated.time) as UTCTimestamp,
          open: updated.open,
          high: updated.high,
          low: updated.low,
          close: updated.close,
        });
      }
    };

    const connect = () => {
      if (unmounted) return;
      setWsStatus("connecting");

      const url = useFallback
        ? `${wsBase}/ws/live?symbol=BTC/USD`
        : "wss://stream.binance.com:9443/ws/btcusdt@trade";

      ws = new WebSocket(url);

      ws.onopen = () => {
        if (!unmounted) setWsStatus("connected");
      };

      ws.onmessage = (event) => {
        if (unmounted) return;
        try {
          const msg = JSON.parse(event.data);
          if (!useFallback && msg?.p != null) {
            // Binance trade stream: p = price, T = trade time (ms)
            applyLiveTick(Number(msg.p), Math.floor(Number(msg.T || Date.now()) / 1000));
          } else if (msg?.price != null) {
            // Backend /ws/live stream
            applyLiveTick(Number(msg.price), Number(msg.timestamp) || Math.floor(Date.now() / 1000));
          }
        } catch {
          // Ignore malformed tick
        }
      };

      ws.onclose = () => {
        if (unmounted) return;
        setWsStatus("disconnected");
        useFallback = !useFallback;
        reconnectTimer = window.setTimeout(connect, 2000);
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, []);

  useEffect(() => {
    runAnalysis();
  }, [runAnalysis]);

  // Live candle countdown timer for active timeframe (matches TradingView)
  useEffect(() => {
    const tickCountdown = () => {
      const step = INTERVAL_SECONDS[interval] ?? 300;
      const nowSec = Math.floor(Date.now() / 1000);
      const remaining = step - (nowSec % step);
      const hrs = Math.floor(remaining / 3600);
      const mins = Math.floor((remaining % 3600) / 60);
      const secs = remaining % 60;
      const mm = String(mins).padStart(2, "0");
      const ss = String(secs).padStart(2, "0");
      setCountdown(hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`);
    };
    tickCountdown();
    const id = window.setInterval(tickCountdown, 1000);
    return () => window.clearInterval(id);
  }, [interval]);

  // Initialize & update Lightweight Chart
  useEffect(() => {
    const container = chartContainerRef.current;
    if (!container) return;

    const formatLocalTime = (time: unknown, withDate = false) => {
      const sec = Number(time);
      if (!Number.isFinite(sec)) return "";
      const d = new Date(sec * 1000);
      if (withDate) {
        return d.toLocaleString("en-GB", {
          day: "2-digit",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        });
      }
      return d.toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      });
    };

    const chart = createChart(container, {
      layout: {
        background: { type: ColorType.Solid, color: isDark ? "#0d1322" : "#ffffff" },
        textColor: isDark ? "#94a3b8" : "#475569",
      },
      grid: {
        vertLines: { color: isDark ? "rgba(148,163,184,0.08)" : "rgba(15,23,42,0.06)" },
        horzLines: { color: isDark ? "rgba(148,163,184,0.08)" : "rgba(15,23,42,0.06)" },
      },
      localization: {
        timeFormatter: (time: unknown) => formatLocalTime(time, true),
      },
      width: container.clientWidth,
      height: 440,
      timeScale: {
        timeVisible: true,
        secondsVisible: false,
        tickMarkFormatter: (time: unknown) => formatLocalTime(time, false),
      },
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: "#10b981",
      downColor: "#ef4444",
      borderUpColor: "#10b981",
      borderDownColor: "#ef4444",
      wickUpColor: "#10b981",
      wickDownColor: "#ef4444",
    });

    const ema9Series = chart.addSeries(LineSeries, {
      color: "#38bdf8",
      lineWidth: 1,
      title: "EMA 9",
    });

    const ema50Series = chart.addSeries(LineSeries, {
      color: "#f59e0b",
      lineWidth: 2,
      title: "EMA 50",
    });

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    ema9SeriesRef.current = ema9Series;
    ema50SeriesRef.current = ema50Series;

    const handleResize = () => {
      if (chartContainerRef.current && chartRef.current) {
        chartRef.current.applyOptions({ width: chartContainerRef.current.clientWidth });
      }
    };
    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      ema9SeriesRef.current = null;
      ema50SeriesRef.current = null;
    };
  }, [isDark]);

  useEffect(() => {
    if (!candleSeriesRef.current || candles.length === 0) return;

    const cData: CandlestickData<UTCTimestamp>[] = candles.map((c) => ({
      time: Number(c.time) as UTCTimestamp,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
    }));
    candleSeriesRef.current.setData(cData);
    lastCandleRef.current = candles[candles.length - 1] ?? null;

    const e9Data: LineData<UTCTimestamp>[] = candles
      .filter((c) => c.ema9 != null)
      .map((c) => ({ time: Number(c.time) as UTCTimestamp, value: Number(c.ema9) }));
    ema9SeriesRef.current?.setData(e9Data);

    const e50Data: LineData<UTCTimestamp>[] = candles
      .filter((c) => c.ema50 != null)
      .map((c) => ({ time: Number(c.time) as UTCTimestamp, value: Number(c.ema50) }));
    ema50SeriesRef.current?.setData(e50Data);

    chartRef.current?.timeScale().fitContent();
  }, [candles]);

  const latestCandle = candles.length > 0 ? candles[candles.length - 1] : null;
  const sig = analysis?.signal_validation?.validated_signal || analysis?.signal || "WAIT";

  return (
    <div className="space-y-6">
      {/* Live Price & Controls Header */}
      <div className="p-4 sm:p-5 rounded-2xl bg-(--panel) border border-(--border) flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center">
            <Bitcoin size={24} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg sm:text-xl font-extrabold text-(--text)">BTC/USD</h2>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                24/7 CRYPTO · TWELVE DATA
              </span>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-bold flex items-center gap-1.5 border ${
                  wsStatus === "connected"
                    ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                    : wsStatus === "connecting"
                      ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                      : "bg-rose-500/15 text-rose-400 border-rose-500/30"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    wsStatus === "connected"
                      ? "bg-emerald-400 animate-pulse"
                      : wsStatus === "connecting"
                        ? "bg-amber-300 animate-pulse"
                        : "bg-rose-400"
                  }`}
                />
                {wsStatus === "connected" ? "LIVE WS" : wsStatus === "connecting" ? "CONNECTING" : "RECONNECTING"}
              </span>
            </div>
            <div className="flex items-baseline gap-2.5 mt-0.5">
              <span className="text-2xl font-black font-mono text-(--text)">
                {livePrice != null
                  ? `$${livePrice.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                  : "Loading..."}
              </span>
              <span className="px-2 py-0.5 rounded-md text-xs font-mono font-bold bg-sky-500/15 text-sky-400 border border-sky-500/30">
                {interval} · {countdown}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-1 rounded-xl bg-(--pill-bg) border border-(--border)">
            {INTERVALS.map((tf) => (
              <button
                key={tf}
                onClick={() => setIntervalValue(tf)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  interval === tf
                    ? "bg-(--panel-hover) text-(--text) shadow-xs"
                    : "text-(--muted) hover:text-(--text)"
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          <button
            onClick={() => {
              fetchCandles();
              fetchLivePrice();
            }}
            className="px-3 py-2 rounded-xl text-xs font-bold bg-(--pill-bg) border border-(--border) hover:bg-(--panel-hover) text-(--text) flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw size={13} className={loadingChart ? "animate-spin" : ""} />
            Refresh Chart
          </button>

          <button
            onClick={runAnalysis}
            disabled={loadingAnalysis}
            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-violet-500/20 text-violet-300 border border-violet-500/40 hover:bg-violet-500/30 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Sparkles size={13} className={loadingAnalysis ? "animate-spin" : ""} />
            {loadingAnalysis ? "Analyzing..." : "Run AI Analysis"}
          </button>
        </div>
      </div>

      {/* Candlestick Chart Card */}
      <div className="p-4 rounded-2xl bg-(--panel) border border-(--border) space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-3">
            <span className="font-bold text-(--text) flex items-center gap-1.5">
              <Activity size={14} className="text-sky-400" />
              BTC/USD ({interval})
            </span>
            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-sky-500/15 text-sky-400 border border-sky-500/30">
              Next bar: {countdown}
            </span>
            <span className="text-sky-400 font-mono">EMA 9: {latestCandle?.ema9?.toFixed(2) ?? "—"}</span>
            <span className="text-amber-400 font-mono">EMA 50: {latestCandle?.ema50?.toFixed(2) ?? "—"}</span>
            <span className="text-(--muted) font-mono">RSI 14: {latestCandle?.rsi?.toFixed(2) ?? "—"}</span>
            <span className="text-(--muted) font-mono">ATR 14: {latestCandle?.atr?.toFixed(2) ?? "—"}</span>
          </div>
          {chartError && <span className="text-rose-400">{chartError}</span>}
        </div>

        <div ref={chartContainerRef} className="w-full rounded-xl overflow-hidden" />
      </div>

      {/* AI Analysis & Signal Validation Section */}
      <div className="p-4 sm:p-5 rounded-2xl bg-(--panel) border border-(--border) space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-(--border)">
          <div className="flex items-center gap-2">
            <Sparkles size={17} className="text-violet-400" />
            <h3 className="text-sm font-bold text-(--text)">BTC/USD AI Analysis Flow</h3>
            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-violet-500/15 text-violet-300 border border-violet-500/30">
              {analysis?.ai_analysis?.model || "qwen3.5:4b"}
            </span>
          </div>
          <span
            className={`px-2.5 py-0.5 rounded text-xs font-bold uppercase w-fit flex items-center gap-1 ${
              sig === "BUY"
                ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40"
                : sig === "SELL"
                  ? "bg-rose-500/20 text-rose-400 border border-rose-500/40"
                  : "bg-amber-500/20 text-amber-300 border border-amber-500/40"
            }`}
          >
            {sig === "BUY" ? <TrendingUp size={13} /> : sig === "SELL" ? <TrendingDown size={13} /> : null}
            SIGNAL: {sig}
          </span>
        </div>

        {analysisError && (
          <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
            {analysisError}
          </div>
        )}

        {analysis && (
          <>
            {/* Live Signal Alert Label */}
            <div className="p-3 rounded-lg bg-(--pill-bg) border border-violet-500/30 font-mono text-xs leading-relaxed space-y-0.5">
              <div>
                <span className="text-(--muted)">BTC/USD Signal: </span>
                <strong className={sig === "BUY" ? "text-emerald-400" : sig === "SELL" ? "text-rose-400" : "text-amber-300"}>
                  {sig}
                </strong>
              </div>
              <div>
                <span className="text-(--muted)">Price: </span>
                <span className="text-(--text) font-semibold">${Number(analysis.price ?? livePrice ?? 0).toFixed(2)}</span>
              </div>
              {analysis.stop_loss != null && analysis.take_profit != null && (
                <div>
                  <span className="text-(--muted)">SL: </span>
                  <span className="text-rose-300 font-semibold">${analysis.stop_loss}</span>
                  <span className="text-(--muted)"> | TP: </span>
                  <span className="text-emerald-300 font-semibold">${analysis.take_profit}</span>
                </div>
              )}
              <div>
                <span className="text-(--muted)">Confidence: </span>
                <span className="text-(--text) font-semibold">
                  {analysis.signal_validation?.confidence_score ?? "—"}% ({analysis.signal_validation?.confidence_label || "LOW"})
                </span>
              </div>
              <div className="text-(--card-text) font-sans pt-0.5">
                <span className="font-mono text-violet-300 font-semibold">
                  AI ({analysis.ai_analysis?.model || "qwen3.5:4b"}):{" "}
                </span>
                {analysis.ai_analysis?.commentary?.summary ||
                  analysis.ai_analysis?.reasoning ||
                  analysis.ai_analysis?.reason ||
                  analysis.reason}
              </div>
            </div>

            {/* Key Indicators & S/R */}
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs">
              <div className="p-2.5 rounded-lg bg-(--pill-bg) border border-(--border)">
                <span className="text-[10px] text-(--muted) block">EMA 50</span>
                <span className="font-mono font-semibold text-(--text)">
                  {analysis.technical_indicators?.ema50?.toFixed(2) ?? "—"}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-(--pill-bg) border border-(--border)">
                <span className="text-[10px] text-(--muted) block">EMA 200</span>
                <span className="font-mono font-semibold text-(--text)">
                  {analysis.technical_indicators?.ema200?.toFixed(2) ?? "—"}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-(--pill-bg) border border-(--border)">
                <span className="text-[10px] text-(--muted) block">RSI 14</span>
                <span className="font-mono font-semibold text-(--text)">
                  {analysis.technical_indicators?.rsi14?.toFixed(2) ?? "—"}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-(--pill-bg) border border-(--border)">
                <span className="text-[10px] text-(--muted) block">MACD Hist</span>
                <span className={`font-mono font-semibold ${(analysis.technical_indicators?.macd?.hist ?? 0) >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                  {analysis.technical_indicators?.macd?.hist?.toFixed(2) ?? "—"}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-(--pill-bg) border border-(--border)">
                <span className="text-[10px] text-(--muted) block">Nearest Support</span>
                <span className="font-mono font-semibold text-emerald-400">
                  ${analysis.support_resistance?.nearest_support?.toFixed(2) ?? "—"}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-(--pill-bg) border border-(--border)">
                <span className="text-[10px] text-(--muted) block">Nearest Resistance</span>
                <span className="font-mono font-semibold text-rose-400">
                  ${analysis.support_resistance?.nearest_resistance?.toFixed(2) ?? "—"}
                </span>
              </div>
            </div>

            {/* Ollama Interpretation & Signal Validation */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-(--pill-bg) border border-violet-500/25 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-violet-300">Ollama Interpretation</span>
                  <span className="font-mono text-[10px] text-(--text)">
                    Bias: {analysis.ai_analysis?.ai_bias || "WAIT"} · {analysis.ai_analysis?.ai_confidence ?? "—"}%
                  </span>
                </div>
                {analysis.ai_analysis?.commentary?.ema_macd_view && (
                  <p className="text-[11px] text-(--muted)">
                    <strong className="text-(--text)">EMA/MACD: </strong>
                    {analysis.ai_analysis.commentary.ema_macd_view}
                  </p>
                )}
                {analysis.ai_analysis?.commentary?.support_resistance_view && (
                  <p className="text-[11px] text-(--muted)">
                    <strong className="text-(--text)">S/R View: </strong>
                    {analysis.ai_analysis.commentary.support_resistance_view}
                  </p>
                )}
                {analysis.risk_config && (
                  <p className="text-[11px] text-emerald-300 font-mono">
                    Risk ({analysis.risk_config.risk_mode}): ATR×{analysis.risk_config.atr_multiplier} · R:R 1:{analysis.risk_config.risk_reward}
                  </p>
                )}
              </div>

              <div className="p-3 rounded-lg bg-(--pill-bg) border border-emerald-500/25 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-emerald-300 flex items-center gap-1.5">
                    <Shield size={13} />
                    Signal Validation
                  </span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${analysis.signal_validation?.approved ? "bg-emerald-500/20 text-emerald-400" : "bg-amber-500/20 text-amber-300"}`}>
                    {analysis.signal_validation?.approved ? "APPROVED" : `WAIT (${sig})`}
                  </span>
                </div>
                <div className="space-y-1">
                  {(analysis.signal_validation?.risk_checks || []).map((chk, i) => (
                    <div key={i} className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-(--muted) capitalize">{chk.check.replace(/_/g, " ")}</span>
                      <span className={chk.passed ? "text-emerald-400 font-semibold truncate" : "text-amber-300 font-semibold truncate"} title={chk.detail}>
                        {chk.passed ? "PASS" : "WARN"} · {chk.detail}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
