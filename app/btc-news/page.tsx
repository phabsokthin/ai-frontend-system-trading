"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Bitcoin,
  CalendarDays,
  Clock,
  ExternalLink,
  Newspaper,
  RefreshCw,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import GoogleTranslate from "../components/GoogleTranslate";

const BACKEND_BASE_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ??
  process.env.NEXT_PUBLIC_MARKET_API_URL?.replace(/\/api\/candles\/?$/, "") ??
  "http://localhost:8000";

type BtcArticle = {
  id: string;
  title: string;
  body: string;
  source: string;
  url: string;
  categories: string;
  published_at: string;
  sentiment: "BULLISH" | "BEARISH" | "NEUTRAL";
};

type BtcNewsResponse = {
  success: boolean;
  symbol: string;
  source_status: string;
  updated_at: string;
  summary: {
    total: number;
    bullish: number;
    bearish: number;
    neutral: number;
    overall_sentiment: "BULLISH" | "BEARISH" | "NEUTRAL";
  };
  articles: BtcArticle[];
  macro_filter: {
    allowed: boolean;
    reason: string;
    market_news_note: string;
    events: Array<{
      name?: string;
      title?: string;
      time?: string;
      currency?: string;
      impact?: string;
      forecast?: string;
      previous?: string;
    }>;
  };
};

export default function BtcNewsPage() {
  const [data, setData] = useState<BtcNewsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sentimentFilter, setSentimentFilter] = useState<"ALL" | "BULLISH" | "BEARISH" | "NEUTRAL">("ALL");
  const [todayLabel, setTodayLabel] = useState("");

  useEffect(() => {
    setTodayLabel(
      new Date().toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    );
  }, []);

  const fetchBtcNews = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${BACKEND_BASE_URL}/api/news/btc?limit=24`, { cache: "no-store" });
      if (!res.ok) {
        throw new Error(`Failed to fetch BTC news (${res.status})`);
      }
      const json: BtcNewsResponse = await res.json();
      setData(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load BTC news");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBtcNews();
    const timer = window.setInterval(fetchBtcNews, 120000);
    return () => window.clearInterval(timer);
  }, [fetchBtcNews]);

  const filteredArticles = (data?.articles || []).filter(
    (a) => sentimentFilter === "ALL" || a.sentiment === sentimentFilter
  );

  const overall = data?.summary?.overall_sentiment || "NEUTRAL";

  return (
    <div id="overview" className="space-y-6">
      <header className="topbar">
        <div>
          <div className="breadcrumb">Workspace / BTC News</div>
          <h1 className="flex items-center gap-2.5">
            <Bitcoin size={22} className="text-orange-400" />
            <span>BTC/USD News & Macro Impact</span>
          </h1>
        </div>

        <div className="topbar-actions">
          <GoogleTranslate variant="topbar" />

          <button
            type="button"
            onClick={fetchBtcNews}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-(--panel) hover:bg-(--panel-hover) border border-(--card-border) text-xs font-medium text-white transition-all cursor-pointer"
          >
            <RefreshCw size={13} className={loading ? "animate-spin text-orange-400" : ""} />
            <span>Refresh News</span>
          </button>

          <Link
            href="/btcusd"
            className="flex items-center gap-1.5 rounded-lg bg-orange-500/20 border border-orange-500/40 px-3 py-1.5 text-xs font-semibold text-orange-300 hover:bg-orange-500/30 transition-all"
          >
            <span>BTC/USD Chart</span>
            <ArrowUpRight size={13} />
          </Link>

          <div className="date-display">
            <CalendarDays size={17} />
            {todayLabel}
          </div>
        </div>
      </header>

      {/* Sentiment KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-(--panel) border border-(--card-border)">
          <span className="text-[10px] uppercase font-bold text-(--muted) block">Overall BTC Sentiment</span>
          <div
            className={`mt-1 text-xl font-black font-mono flex items-center gap-2 ${
              overall === "BULLISH"
                ? "text-emerald-400"
                : overall === "BEARISH"
                  ? "text-rose-400"
                  : "text-amber-300"
            }`}
          >
            {overall === "BULLISH" ? <TrendingUp size={18} /> : overall === "BEARISH" ? <TrendingDown size={18} /> : null}
            {overall}
          </div>
          <span className="text-[11px] text-(--muted)">{data?.summary?.total ?? 0} live headlines</span>
        </div>

        <div className="p-4 rounded-xl bg-(--panel) border border-emerald-500/30">
          <span className="text-[10px] uppercase font-bold text-emerald-400 block">Bullish Headlines</span>
          <div className="mt-1 text-2xl font-black font-mono text-emerald-400">
            {data?.summary?.bullish ?? 0}
          </div>
          <span className="text-[11px] text-(--muted)">ETF inflows, adoption, rate cuts</span>
        </div>

        <div className="p-4 rounded-xl bg-(--panel) border border-rose-500/30">
          <span className="text-[10px] uppercase font-bold text-rose-400 block">Bearish Headlines</span>
          <div className="mt-1 text-2xl font-black font-mono text-rose-400">
            {data?.summary?.bearish ?? 0}
          </div>
          <span className="text-[11px] text-(--muted)">Outflows, hacks, hawkish Fed</span>
        </div>

        <div className="p-4 rounded-xl bg-(--panel) border border-(--card-border)">
          <span className="text-[10px] uppercase font-bold text-(--muted) block">USD Macro Filter</span>
          <div
            className={`mt-1 text-base font-black font-mono ${
              data?.macro_filter?.allowed ? "text-emerald-400" : "text-rose-400"
            }`}
          >
            {data?.macro_filter?.allowed ? "CLEAR" : "HIGH RISK"}
          </div>
          <span className="text-[11px] text-(--muted) line-clamp-1">
            {data?.macro_filter?.reason || "Checking economic calendar"}
          </span>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 rounded-lg bg-(--panel) border border-(--card-border) text-xs font-bold gap-1">
          {(["ALL", "BULLISH", "BEARISH", "NEUTRAL"] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSentimentFilter(s)}
              className={`px-3 py-1 rounded-md transition-all cursor-pointer ${
                sentimentFilter === s
                  ? s === "BULLISH"
                    ? "bg-emerald-500/20 text-emerald-400"
                    : s === "BEARISH"
                      ? "bg-rose-500/20 text-rose-400"
                      : s === "NEUTRAL"
                        ? "bg-amber-500/20 text-amber-300"
                        : "bg-[#2962ff] text-white"
                  : "text-(--muted) hover:text-(--card-text)"
              }`}
            >
              {s}
            </button>
          ))}
        </div>

        {error && (
          <div className="text-xs text-rose-400 flex items-center gap-1.5">
            <ShieldAlert size={14} />
            {error}
          </div>
        )}
      </div>

      {/* Headlines Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredArticles.length > 0 ? (
          filteredArticles.map((article) => (
            <a
              key={article.id}
              href={article.url}
              target="_blank"
              rel="noopener noreferrer"
              className="p-4 rounded-xl bg-(--panel) border border-(--card-border) hover:border-orange-500/40 transition-all flex flex-col justify-between gap-3 group"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="font-bold text-orange-300 uppercase tracking-wider">
                    {article.source}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded font-bold border ${
                      article.sentiment === "BULLISH"
                        ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                        : article.sentiment === "BEARISH"
                          ? "bg-rose-500/15 text-rose-400 border-rose-500/30"
                          : "bg-(--pill-bg) text-(--muted) border-(--card-border)"
                    }`}
                  >
                    {article.sentiment}
                  </span>
                </div>
                <h3 className="text-sm font-bold text-white group-hover:text-orange-300 transition-colors leading-snug">
                  {article.title}
                </h3>
                <p className="text-xs text-(--muted) leading-relaxed line-clamp-3">
                  {article.body}
                </p>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-(--card-border)/60 text-[11px] text-(--muted)">
                <span className="flex items-center gap-1 font-mono">
                  <Clock size={11} />
                  {new Date(article.published_at).toLocaleString()}
                </span>
                <span className="flex items-center gap-1 text-orange-300 font-semibold">
                  Read
                  <ExternalLink size={11} />
                </span>
              </div>
            </a>
          ))
        ) : (
          <div className="md:col-span-2 p-8 rounded-xl bg-(--panel) border border-(--card-border) text-center text-xs text-(--muted)">
            {loading ? "Loading live BTC/USD news..." : "No BTC news articles found for this filter."}
          </div>
        )}
      </div>

      {/* USD Macro Catalysts Affecting BTC/USD */}
      <div className="p-4 sm:p-5 rounded-xl bg-(--panel) border border-(--card-border) space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Newspaper size={16} className="text-amber-400" />
            <h2 className="text-sm font-bold text-white">USD Macro Catalysts Affecting BTC/USD</h2>
          </div>
          <span className="text-[10px] font-mono font-bold text-amber-300">FOREX FACTORY</span>
        </div>

        <p className="text-xs text-(--muted)">
          {data?.macro_filter?.market_news_note || "No major high-impact USD events blocking right now."}
        </p>

        {data?.macro_filter?.events && data.macro_filter.events.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {data.macro_filter.events.map((evt, idx) => (
              <div
                key={idx}
                className="p-2.5 rounded-lg bg-(--pill-bg) border border-(--card-border) flex items-center justify-between gap-2 text-xs"
              >
                <div>
                  <strong className="text-white block">{evt.name || evt.title}</strong>
                  <span className="text-[10px] text-(--muted)">
                    {evt.currency || "USD"} · Forecast: {evt.forecast || "—"} · Prev: {evt.previous || "—"}
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  {evt.impact || "HIGH"}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
