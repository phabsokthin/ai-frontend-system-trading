"use client";

import React, { useState, useMemo, useEffect } from "react";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  TrendingDown,
  DollarSign,
  Percent,
  Award,
  Clock,
  BarChart2,
  List,
  Sparkles,
  CalendarCheck,
  CalendarDays,
  MoveHorizontal,
  X,
} from "lucide-react";
import { useTrades, TradeDocument } from "../composable/useCollection";

const BACKEND_BASE_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ??
  process.env.NEXT_PUBLIC_MARKET_API_URL?.replace(/\/api\/candles\/?$/, "") ??
  "http://localhost:8000";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function getTradeDateKey(trade: TradeDocument): string | null {
  const rawDate = trade.exit_time || trade.entry_time || trade.createdAt;
  if (!rawDate) return null;
  try {
    const d =
      typeof rawDate === "object" && rawDate?.toDate
        ? rawDate.toDate()
        : new Date(rawDate);
    if (isNaN(d.getTime())) return null;
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  } catch {
    return null;
  }
}

function getTradePnL(trade: TradeDocument): { profit: number; points: number } {
  const points = Number(trade.final_pnl_points ?? trade.pnl_points ?? 0) || 0;
  const profit =
    trade.profit !== undefined && trade.profit !== null && Number(trade.profit) !== 0
      ? Number(trade.profit)
      : points * (Number(trade.volume) || 1) * 10;
  return { profit, points };
}

function formatCurrency(val: number): string {
  const prefix = val >= 0 ? "+" : "-";
  return `${prefix}$${Math.abs(val).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatPoints(val: number): string {
  const prefix = val >= 0 ? "+" : "";
  return `${prefix}${val.toFixed(1)} pts`;
}

function formatTime(val: any): string {
  if (!val) return "—";
  try {
    const d = typeof val === "object" && val?.toDate ? val.toDate() : new Date(val);
    if (isNaN(d.getTime())) return String(val);
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  } catch {
    return String(val);
  }
}

export default function PNLSystem() {
  const { trades: firestoreTrades, loading } = useTrades({ limitCount: 500 });
  const [backendTrades, setBackendTrades] = useState<TradeDocument[]>([]);

  useEffect(() => {
    let active = true;
    fetch(`${BACKEND_BASE_URL}/api/trades/history?limit=200`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && Array.isArray(data?.trades)) {
          setBackendTrades(data.trades);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Merge Firestore and backend trade history without duplicates
  const rawTrades = useMemo(() => {
    const byId = new Map<string, TradeDocument>();
    for (const t of [...backendTrades, ...(firestoreTrades || [])]) {
      const key = String(t.id || t.ticket || `${t.entry_time}_${t.entry_price}`);
      byId.set(key, t);
    }
    return Array.from(byId.values());
  }, [backendTrades, firestoreTrades]);

  const [today, setToday] = useState<Date | null>(null);
  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const [selectedMonth, setSelectedMonth] = useState<number>(0);

  useEffect(() => {
    const now = new Date();
    setToday(now);
    setSelectedYear(now.getFullYear());
    setSelectedMonth(now.getMonth());
  }, []);
  const [activeTab, setActiveTab] = useState<"calendar" | "chart" | "journal">("calendar");
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);
  const [selectedTrade, setSelectedTrade] = useState<TradeDocument | null>(null);

  const [dayPage, setDayPage] = useState(1);
  const dayPageSize = 8;
  const [journalPage, setJournalPage] = useState(1);
  const journalPageSize = 10;

  const closedTrades = useMemo(() => {
    return rawTrades.filter((t) => {
      const s = String(t.status || "").toUpperCase();
      return s.startsWith("CLOSED") || s === "MANUALLY_CLOSED";
    });
  }, [rawTrades]);

  const tradesByDate = useMemo(() => {
    const map: Record<string, TradeDocument[]> = {};
    for (const t of closedTrades) {
      const key = getTradeDateKey(t);
      if (key) {
        if (!map[key]) map[key] = [];
        map[key].push(t);
      }
    }
    return map;
  }, [closedTrades]);

  const handlePrevMonth = () => {
    if (selectedMonth === 0) {
      setSelectedMonth(11);
      setSelectedYear((prev) => prev - 1);
    } else {
      setSelectedMonth((prev) => prev - 1);
    }
  };

  const handleNextMonth = () => {
    if (selectedMonth === 11) {
      setSelectedMonth(0);
      setSelectedYear((prev) => prev + 1);
    } else {
      setSelectedMonth((prev) => prev + 1);
    }
  };

  const handleJumpToToday = () => {
    const now = today ?? new Date();
    setSelectedYear(now.getFullYear());
    setSelectedMonth(now.getMonth());
    const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    setSelectedDayKey(todayKey);
    setDayPage(1);
  };

  const monthMetrics = useMemo(() => {
    const prefix = `${selectedYear}-${String(selectedMonth + 1).padStart(2, "0")}`;
    let totalProfit = 0;
    let totalPoints = 0;
    let grossWins = 0;
    let grossLosses = 0;
    let winCount = 0;
    let lossCount = 0;
    let totalTrades = 0;

    const dailyProfitMap: Record<string, { profit: number; points: number; trades: number }> = {};
    let greenDays = 0;
    let redDays = 0;
    let breakevenDays = 0;
    let bestDay = { date: "", profit: -Infinity };
    let worstDay = { date: "", profit: Infinity };

    for (const [dateKey, dayTrades] of Object.entries(tradesByDate)) {
      if (dateKey.startsWith(prefix)) {
        let dayP = 0;
        let dayPts = 0;
        for (const t of dayTrades) {
          const { profit, points } = getTradePnL(t);
          totalProfit += profit;
          totalPoints += points;
          dayP += profit;
          dayPts += points;
          totalTrades += 1;

          if (profit > 0) {
            grossWins += profit;
            winCount += 1;
          } else if (profit < 0) {
            grossLosses += Math.abs(profit);
            lossCount += 1;
          }
        }

        dailyProfitMap[dateKey] = { profit: dayP, points: dayPts, trades: dayTrades.length };

        if (dayP > 0) {
          greenDays += 1;
          if (dayP > bestDay.profit) bestDay = { date: dateKey, profit: dayP };
        } else if (dayP < 0) {
          redDays += 1;
          if (dayP < worstDay.profit) worstDay = { date: dateKey, profit: dayP };
        } else {
          breakevenDays += 1;
        }
      }
    }

    const winRate = totalTrades > 0 ? (winCount / totalTrades) * 100 : 0;
    const profitFactor = grossLosses > 0 ? grossWins / grossLosses : grossWins > 0 ? 99.9 : 0;
    const tradingDays = greenDays + redDays + breakevenDays;
    const dayWinRate = tradingDays > 0 ? (greenDays / tradingDays) * 100 : 0;
    const avgDailyProfit = tradingDays > 0 ? totalProfit / tradingDays : 0;

    return {
      totalProfit,
      totalPoints,
      winRate,
      profitFactor,
      winCount,
      lossCount,
      totalTrades,
      greenDays,
      redDays,
      breakevenDays,
      tradingDays,
      dayWinRate,
      avgDailyProfit,
      bestDay: bestDay.profit !== -Infinity ? bestDay : null,
      worstDay: worstDay.profit !== Infinity ? worstDay : null,
      dailyProfitMap,
    };
  }, [tradesByDate, selectedYear, selectedMonth]);

  const calendarWeeks = useMemo(() => {
    const firstDayIndex = new Date(selectedYear, selectedMonth, 1).getDay();
    const totalDays = new Date(selectedYear, selectedMonth + 1, 0).getDate();
    const prevMonthDays = new Date(selectedYear, selectedMonth, 0).getDate();

    const weeks: Array<{
      days: Array<{
        dayNumber: number;
        isCurrentMonth: boolean;
        dateKey: string;
        isToday: boolean;
        trades: TradeDocument[];
        dailyProfit: number;
        dailyPoints: number;
        winCount: number;
        lossCount: number;
      }>;
      weekSummary: {
        totalProfit: number;
        totalPoints: number;
        tradeCount: number;
        winCount: number;
        lossCount: number;
      };
    }> = [];

    let currentWeekDays: any[] = [];
    let weekProfit = 0;
    let weekPoints = 0;
    let weekTrades = 0;
    let weekWins = 0;
    let weekLosses = 0;

    for (let i = firstDayIndex - 1; i >= 0; i--) {
      const dayNum = prevMonthDays - i;
      const prevMonth = selectedMonth === 0 ? 12 : selectedMonth;
      const prevYear = selectedMonth === 0 ? selectedYear - 1 : selectedYear;
      const key = `${prevYear}-${String(prevMonth).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
      currentWeekDays.push({
        dayNumber: dayNum,
        isCurrentMonth: false,
        dateKey: key,
        isToday: false,
        trades: tradesByDate[key] || [],
        dailyProfit: 0,
        dailyPoints: 0,
        winCount: 0,
        lossCount: 0,
      });
    }

    const todayDateKey = today
      ? `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`
      : "";

    for (let day = 1; day <= totalDays; day++) {
      const dateKey = `${selectedYear}-${String(selectedMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const dayTrades = tradesByDate[dateKey] || [];

      let dProfit = 0;
      let dPoints = 0;
      let dWins = 0;
      let dLosses = 0;

      for (const t of dayTrades) {
        const { profit, points } = getTradePnL(t);
        dProfit += profit;
        dPoints += points;
        if (profit > 0) dWins++;
        else if (profit < 0) dLosses++;
      }

      weekProfit += dProfit;
      weekPoints += dPoints;
      weekTrades += dayTrades.length;
      weekWins += dWins;
      weekLosses += dLosses;

      currentWeekDays.push({
        dayNumber: day,
        isCurrentMonth: true,
        dateKey,
        isToday: dateKey === todayDateKey,
        trades: dayTrades,
        dailyProfit: dProfit,
        dailyPoints: dPoints,
        winCount: dWins,
        lossCount: dLosses,
      });

      if (currentWeekDays.length === 7) {
        weeks.push({
          days: currentWeekDays,
          weekSummary: {
            totalProfit: weekProfit,
            totalPoints: weekPoints,
            tradeCount: weekTrades,
            winCount: weekWins,
            lossCount: weekLosses,
          },
        });
        currentWeekDays = [];
        weekProfit = 0;
        weekPoints = 0;
        weekTrades = 0;
        weekWins = 0;
        weekLosses = 0;
      }
    }

    if (currentWeekDays.length > 0) {
      let nextDay = 1;
      const nextMonth = selectedMonth === 11 ? 1 : selectedMonth + 2;
      const nextYear = selectedMonth === 11 ? selectedYear + 1 : selectedYear;
      while (currentWeekDays.length < 7) {
        const key = `${nextYear}-${String(nextMonth).padStart(2, "0")}-${String(nextDay).padStart(2, "0")}`;
        currentWeekDays.push({
          dayNumber: nextDay,
          isCurrentMonth: false,
          dateKey: key,
          isToday: false,
          trades: tradesByDate[key] || [],
          dailyProfit: 0,
          dailyPoints: 0,
          winCount: 0,
          lossCount: 0,
        });
        nextDay++;
      }
      weeks.push({
        days: currentWeekDays,
        weekSummary: {
          totalProfit: weekProfit,
          totalPoints: weekPoints,
          tradeCount: weekTrades,
          winCount: weekWins,
          lossCount: weekLosses,
        },
      });
    }

    return weeks;
  }, [selectedYear, selectedMonth, tradesByDate, today]);

  const selectedDayTrades = useMemo(() => {
    if (!selectedDayKey) return [];
    return tradesByDate[selectedDayKey] || [];
  }, [selectedDayKey, tradesByDate]);

  const dayTradesTotalPages = Math.max(1, Math.ceil(selectedDayTrades.length / dayPageSize));
  const paginatedDayTrades = selectedDayTrades.slice(
    (dayPage - 1) * dayPageSize,
    dayPage * dayPageSize
  );

  const sortedDailyEntries = useMemo(() => {
    return Object.entries(monthMetrics.dailyProfitMap).sort((a, b) =>
      b[0].localeCompare(a[0])
    );
  }, [monthMetrics.dailyProfitMap]);

  const journalTotalPages = Math.max(1, Math.ceil(sortedDailyEntries.length / journalPageSize));
  const paginatedDailyEntries = sortedDailyEntries.slice(
    (journalPage - 1) * journalPageSize,
    journalPage * journalPageSize
  );

  if (loading && rawTrades.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center min-h-[50vh] text-(--muted) text-sm">
        Calculating PnL Metrics...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Month Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-(--border)">
        <div className="flex items-center gap-3">
          <span className="p-2.5 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
            <CalendarCheck size={20} />
          </span>
          <div>
            <h2 className="text-xl font-extrabold tracking-tight text-(--text)">
              Trading PnL & Performance Calendar
            </h2>
            <p className="text-xs text-(--muted)">
              Day-by-day profitability, win consistency, point distribution & trade journal.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start md:self-auto flex-wrap">
          <div className="flex items-center bg-(--panel) border border-(--border) rounded-xl p-1">
            <button
              onClick={handlePrevMonth}
              className="p-1.5 hover:bg-(--panel-hover) rounded-lg text-(--text) transition-colors cursor-pointer"
              title="Previous Month"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="px-3 text-xs md:text-sm font-bold min-w-32.5 text-center select-none font-mono">
              {MONTH_NAMES[selectedMonth]} {selectedYear}
            </span>
            <button
              onClick={handleNextMonth}
              className="p-1.5 hover:bg-(--panel-hover) rounded-lg text-(--text) transition-colors cursor-pointer"
              title="Next Month"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <button
            onClick={handleJumpToToday}
            className="px-3 py-2 rounded-xl text-xs font-bold bg-blue-500/15 text-blue-400 border border-blue-500/30 hover:bg-blue-500/25 transition-all cursor-pointer flex items-center gap-1.5"
          >
            <Sparkles size={13} />
            Today
          </button>
        </div>
      </div>

      {/* Month Performance KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3.5">
        <div className="p-4 rounded-2xl bg-(--panel) border border-(--border) space-y-1.5">
          <div className="flex items-center justify-between text-xs text-(--muted) font-semibold">
            <span>Net Monthly PnL</span>
            <DollarSign size={15} className="text-emerald-400" />
          </div>
          <div
            className={`text-lg md:text-xl font-black font-mono tracking-tight ${
              monthMetrics.totalProfit >= 0 ? "text-emerald-400" : "text-rose-400"
            }`}
          >
            {formatCurrency(monthMetrics.totalProfit)}
          </div>
          <div className="text-[11px] font-mono text-(--muted)">
            {formatPoints(monthMetrics.totalPoints)}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-(--panel) border border-(--border) space-y-1.5">
          <div className="flex items-center justify-between text-xs text-(--muted) font-semibold">
            <span>Trade Win Rate</span>
            <Percent size={15} className="text-blue-400" />
          </div>
          <div className="text-lg md:text-xl font-black font-mono text-(--text)">
            {monthMetrics.winRate.toFixed(1)}%
          </div>
          <div className="text-[11px] font-mono text-(--muted)">
            {monthMetrics.winCount}W / {monthMetrics.lossCount}L ({monthMetrics.totalTrades} trades)
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-(--panel) border border-(--border) space-y-1.5">
          <div className="flex items-center justify-between text-xs text-(--muted) font-semibold">
            <span>Green Days</span>
            <CalendarDays size={15} className="text-purple-400" />
          </div>
          <div className="text-lg md:text-xl font-black font-mono text-emerald-400">
            {monthMetrics.greenDays}{" "}
            <span className="text-xs font-normal text-(--muted)">/ {monthMetrics.tradingDays} days</span>
          </div>
          <div className="text-[11px] font-mono text-(--muted)">
            {monthMetrics.dayWinRate.toFixed(1)}% consistency
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-(--panel) border border-(--border) space-y-1.5">
          <div className="flex items-center justify-between text-xs text-(--muted) font-semibold">
            <span>Profit Factor</span>
            <Award size={15} className="text-amber-400" />
          </div>
          <div className="text-lg md:text-xl font-black font-mono text-(--text)">
            {monthMetrics.profitFactor.toFixed(2)}
          </div>
          <div className="text-[11px] font-mono text-(--muted)">
            Avg: {formatCurrency(monthMetrics.avgDailyProfit)} / day
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-(--panel) border border-(--border) space-y-1.5">
          <div className="flex items-center justify-between text-xs text-(--muted) font-semibold">
            <span>Best Day</span>
            <TrendingUp size={15} className="text-emerald-400" />
          </div>
          <div className="text-lg md:text-xl font-black font-mono text-emerald-400">
            {monthMetrics.bestDay ? formatCurrency(monthMetrics.bestDay.profit) : "—"}
          </div>
          <div className="text-[11px] font-mono text-(--muted) truncate">
            {monthMetrics.bestDay?.date || "No trades yet"}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-(--panel) border border-(--border) space-y-1.5">
          <div className="flex items-center justify-between text-xs text-(--muted) font-semibold">
            <span>Worst Day</span>
            <TrendingDown size={15} className="text-rose-400" />
          </div>
          <div className="text-lg md:text-xl font-black font-mono text-rose-400">
            {monthMetrics.worstDay ? formatCurrency(monthMetrics.worstDay.profit) : "—"}
          </div>
          <div className="text-[11px] font-mono text-(--muted) truncate">
            {monthMetrics.worstDay?.date || "No trades yet"}
          </div>
        </div>
      </div>

      {/* View Switcher Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 flex-wrap">
        <div className="inline-flex items-center p-1 rounded-xl bg-(--panel) border border-(--border) text-xs font-bold">
          <button
            onClick={() => setActiveTab("calendar")}
            className={`px-3.5 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === "calendar"
                ? "bg-(--panel-hover) text-(--text) shadow-sm"
                : "text-(--muted) hover:text-(--text)"
            }`}
          >
            <CalendarIcon size={14} />
            Calendar View
          </button>
          <button
            onClick={() => setActiveTab("chart")}
            className={`px-3.5 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === "chart"
                ? "bg-(--panel-hover) text-(--text) shadow-sm"
                : "text-(--muted) hover:text-(--text)"
            }`}
          >
            <BarChart2 size={14} />
            PnL Analytics Chart
          </button>
          <button
            onClick={() => setActiveTab("journal")}
            className={`px-3.5 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === "journal"
                ? "bg-(--panel-hover) text-(--text) shadow-sm"
                : "text-(--muted) hover:text-(--text)"
            }`}
          >
            <List size={14} />
            Daily Journal Log
          </button>
        </div>

        {selectedDayKey && (
          <div className="text-xs font-semibold text-(--muted) flex items-center gap-2">
            <span>Selected Date:</span>
            <span className="font-mono text-(--text) font-bold bg-(--panel) border border-(--border) px-2 py-0.5 rounded-md">
              {selectedDayKey} ({selectedDayTrades.length} trades)
            </span>
            <button
              onClick={() => setSelectedDayKey(null)}
              className="text-blue-400 hover:underline cursor-pointer text-[11px]"
            >
              Clear
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: CALENDAR VIEW */}
      {activeTab === "calendar" && (
        <div className="space-y-4">
          <div className="md:hidden flex items-center justify-between text-[11px] text-(--muted) px-1 font-medium">
            <span className="flex items-center gap-1.5">
              <MoveHorizontal size={13} className="text-amber-400 animate-pulse" />
              Scroll horizontally behind Weekly Total
            </span>
            <span className="text-[10px] text-blue-400 font-bold font-mono">
              Weekly Total Pinned →
            </span>
          </div>

          <div className="rounded-2xl bg-(--panel) border border-(--border) overflow-hidden">
            <div className="overflow-x-auto">
              <div className="min-w-212.5 md:min-w-full">
                <div className="grid grid-cols-[repeat(7,minmax(100px,1fr))_minmax(115px,130px)] border-b border-(--border) bg-(--pill-bg) text-xs font-bold text-(--muted)">
                  {WEEKDAYS.map((day) => (
                    <div key={day} className="py-3 px-2 text-center uppercase tracking-wider">
                      {day}
                    </div>
                  ))}
                  <div className="sticky right-0 z-20 py-3 px-2 text-center uppercase tracking-wider text-blue-400 border-l border-(--border) bg-(--panel)">
                    Weekly Total
                  </div>
                </div>

                <div className="divide-y divide-(--border)">
                  {calendarWeeks.map((week, wIdx) => (
                    <div
                      key={wIdx}
                      className="grid grid-cols-[repeat(7,minmax(100px,1fr))_minmax(115px,130px)] min-h-26.25 md:min-h-30"
                    >
                      {week.days.map((day, dIdx) => {
                        const hasTrades = day.trades.length > 0;
                        const isProfit = day.dailyProfit > 0;
                        const isLoss = day.dailyProfit < 0;
                        const isSelected = selectedDayKey === day.dateKey;

                        return (
                          <div
                            key={dIdx}
                            onClick={() => {
                              setSelectedDayKey(day.dateKey);
                              setDayPage(1);
                            }}
                            className={`relative z-0 p-2 md:p-2.5 flex flex-col justify-between border-r border-(--border) transition-all cursor-pointer select-none group ${
                              !day.isCurrentMonth
                                ? "opacity-35 hover:opacity-70"
                                : isSelected
                                ? "ring-2 ring-blue-500 bg-blue-500/15"
                                : isProfit
                                ? "bg-emerald-500/10 hover:bg-emerald-500/15"
                                : isLoss
                                ? "bg-rose-500/10 hover:bg-rose-500/15"
                                : "hover:bg-(--panel-hover)"
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span
                                className={`text-xs font-mono font-bold w-6 h-6 rounded-full flex items-center justify-center ${
                                  day.isToday
                                    ? "bg-blue-600 text-white"
                                    : isSelected
                                    ? "bg-white text-slate-900"
                                    : "text-(--muted) group-hover:text-(--text)"
                                }`}
                              >
                                {day.dayNumber}
                              </span>
                              {hasTrades && (
                                <span className="text-[10px] font-mono text-(--muted)">
                                  {day.trades.length}t
                                </span>
                              )}
                            </div>

                            <div className="my-1">
                              {hasTrades ? (
                                <div className="space-y-0.5">
                                  <div
                                    className={`text-xs md:text-sm font-black font-mono tracking-tight ${
                                      isProfit
                                        ? "text-emerald-400"
                                        : isLoss
                                        ? "text-rose-400"
                                        : "text-(--muted)"
                                    }`}
                                  >
                                    {formatCurrency(day.dailyProfit)}
                                  </div>
                                  <div className="text-[10px] font-mono text-(--muted) truncate">
                                    {formatPoints(day.dailyPoints)}
                                  </div>
                                </div>
                              ) : (
                                <div className="h-4" />
                              )}
                            </div>

                            <div className="flex items-center justify-between text-[10px] font-mono">
                              {hasTrades ? (
                                <span
                                  className={`px-1.5 py-0.5 rounded font-bold text-[9px] ${
                                    isProfit
                                      ? "bg-emerald-500/20 text-emerald-300"
                                      : isLoss
                                      ? "bg-rose-500/20 text-rose-300"
                                      : "bg-(--pill-bg) text-(--muted)"
                                  }`}
                                >
                                  {day.winCount}W / {day.lossCount}L
                                </span>
                              ) : (
                                <span />
                              )}
                            </div>
                          </div>
                        );
                      })}

                      <div className="sticky right-0 z-10 p-2.5 flex flex-col justify-between border-l border-(--border) bg-(--panel)">
                        <div className="text-[10px] uppercase font-bold text-(--muted) tracking-wider">
                          Wk {wIdx + 1}
                        </div>
                        {week.weekSummary.tradeCount > 0 ? (
                          <div className="space-y-0.5 my-1">
                            <div
                              className={`text-xs md:text-sm font-black font-mono tracking-tight ${
                                week.weekSummary.totalProfit >= 0 ? "text-emerald-400" : "text-rose-400"
                              }`}
                            >
                              {formatCurrency(week.weekSummary.totalProfit)}
                            </div>
                            <div className="text-[10px] font-mono text-(--muted)">
                              {formatPoints(week.weekSummary.totalPoints)}
                            </div>
                          </div>
                        ) : (
                          <div className="text-xs text-(--muted) font-mono">—</div>
                        )}
                        <div className="text-[10px] font-mono text-(--muted)">
                          {week.weekSummary.tradeCount} trades
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Selected Day Trade Details Drawer */}
          {selectedDayKey && (
            <div className="p-5 rounded-2xl bg-(--panel) border border-(--border) space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-(--border)">
                <div>
                  <h3 className="text-base font-bold flex items-center gap-2 text-(--text)">
                    <Clock size={16} className="text-blue-400" />
                    Trades Executed on {selectedDayKey}
                  </h3>
                  <p className="text-xs text-(--muted)">
                    Individual executions, stop-loss, take-profit, and PnL points for this day.
                  </p>
                </div>
                <button
                  onClick={() => setSelectedDayKey(null)}
                  className="px-3 py-1 rounded-lg text-xs font-semibold bg-(--panel-hover) hover:bg-(--border) transition-colors self-start sm:self-auto cursor-pointer"
                >
                  Close Day View
                </button>
              </div>

              {selectedDayTrades.length === 0 ? (
                <div className="text-center py-8 text-sm text-(--muted)">
                  No trades were executed on {selectedDayKey}.
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-(--border) text-(--muted) font-semibold uppercase tracking-wider text-[10px]">
                          <th className="py-2.5 px-3">Ticket / Symbol</th>
                          <th className="py-2.5 px-3">Type</th>
                          <th className="py-2.5 px-3">Entry Time</th>
                          <th className="py-2.5 px-3">Exit Time</th>
                          <th className="py-2.5 px-3">Entry Price</th>
                          <th className="py-2.5 px-3">Exit Price</th>
                          <th className="py-2.5 px-3">Points</th>
                          <th className="py-2.5 px-3 text-right">Profit ($)</th>
                          <th className="py-2.5 px-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-(--border) font-mono">
                        {paginatedDayTrades.map((trade) => {
                          const { profit, points } = getTradePnL(trade);
                          const isWin = profit > 0;
                          const isBuy = trade.direction === "BUY";

                          return (
                            <tr
                              key={trade.id || String(trade.ticket)}
                              className="hover:bg-(--panel-hover) transition-colors"
                            >
                              <td className="py-3 px-3">
                                <div className="font-bold text-(--text)">
                                  #{trade.ticket || trade.id?.slice(0, 8)}
                                </div>
                                <div className="text-[10px] text-(--muted) font-sans">
                                  {trade.symbol || "XAU/USD"}
                                </div>
                              </td>
                              <td className="py-3 px-3">
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                    isBuy
                                      ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                                      : "bg-rose-500/15 text-rose-400 border border-rose-500/30"
                                  }`}
                                >
                                  {trade.direction || "SELL"}
                                </span>
                              </td>
                              <td className="py-3 px-3 text-(--muted)">
                                {formatTime(trade.entry_time || trade.createdAt)}
                              </td>
                              <td className="py-3 px-3 text-(--muted)">
                                {formatTime(trade.exit_time)}
                              </td>
                              <td className="py-3 px-3 text-(--text)">
                                ${Number(trade.entry_price || 0).toFixed(2)}
                              </td>
                              <td className="py-3 px-3 text-(--text)">
                                ${Number(trade.exit_price || 0).toFixed(2)}
                              </td>
                              <td className={`py-3 px-3 font-bold ${points >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                                {formatPoints(points)}
                              </td>
                              <td className={`py-3 px-3 text-right font-black ${isWin ? "text-emerald-400" : "text-rose-400"}`}>
                                {formatCurrency(profit)}
                              </td>
                              <td className="py-3 px-3 text-right">
                                <button
                                  onClick={() => setSelectedTrade(trade)}
                                  className="px-2.5 py-1 rounded bg-blue-500/15 text-blue-400 hover:bg-blue-500/25 text-[11px] font-bold transition-all cursor-pointer"
                                >
                                  Inspect
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {dayTradesTotalPages > 1 && (
                    <div className="flex items-center justify-between pt-3 border-t border-(--border) text-xs text-(--muted)">
                      <span>
                        Page {dayPage} of {dayTradesTotalPages} ({selectedDayTrades.length} trades)
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          disabled={dayPage <= 1}
                          onClick={() => setDayPage((p) => Math.max(1, p - 1))}
                          className="px-2.5 py-1 rounded bg-(--panel-hover) disabled:opacity-40 cursor-pointer"
                        >
                          Prev
                        </button>
                        <button
                          disabled={dayPage >= dayTradesTotalPages}
                          onClick={() => setDayPage((p) => Math.min(dayTradesTotalPages, p + 1))}
                          className="px-2.5 py-1 rounded bg-(--panel-hover) disabled:opacity-40 cursor-pointer"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: PNL ANALYTICS CHART */}
      {activeTab === "chart" && (
        <div className="p-6 rounded-2xl bg-(--panel) border border-(--border) space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-(--border)">
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-(--muted)">
                Daily Profit & Loss Distribution ({MONTH_NAMES[selectedMonth]} {selectedYear})
              </h3>
              <p className="text-xs text-(--muted) mt-0.5">
                Click any day card to inspect that day&apos;s executions in the calendar.
              </p>
            </div>
            <span className="text-xs font-mono font-bold text-emerald-400">
              Final: {formatCurrency(monthMetrics.totalProfit)}
            </span>
          </div>

          {Object.keys(monthMetrics.dailyProfitMap).length === 0 ? (
            <div className="py-10 text-center text-xs text-(--muted)">
              No closed trades recorded for {MONTH_NAMES[selectedMonth]} {selectedYear}.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {Object.entries(monthMetrics.dailyProfitMap).map(([date, data]) => {
                const isPos = data.profit >= 0;
                return (
                  <div
                    key={date}
                    onClick={() => {
                      setSelectedDayKey(date);
                      setActiveTab("calendar");
                    }}
                    className="p-3.5 rounded-xl bg-(--pill-bg) border border-(--border) flex items-center justify-between cursor-pointer hover:border-blue-500/50 transition-all"
                  >
                    <div>
                      <div className="text-xs font-mono font-bold text-(--text)">{date}</div>
                      <div className="text-[11px] text-(--muted) font-mono">
                        {data.trades} trades | {formatPoints(data.points)}
                      </div>
                    </div>
                    <div className={`text-sm font-mono font-black ${isPos ? "text-emerald-400" : "text-rose-400"}`}>
                      {formatCurrency(data.profit)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: DAILY JOURNAL LOG */}
      {activeTab === "journal" && (
        <div className="p-6 rounded-2xl bg-(--panel) border border-(--border) space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-(--border)">
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-(--muted)">
                Daily Performance Log Table
              </h3>
              <p className="text-xs text-(--muted) mt-0.5">
                Historical breakdown grouped by date with win/loss counts and net PnL.
              </p>
            </div>
            <span className="text-xs font-mono text-(--muted)">
              {Object.keys(monthMetrics.dailyProfitMap).length} Active Trading Days
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-(--border) text-(--muted) font-semibold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Trades</th>
                  <th className="py-3 px-4">Win / Loss</th>
                  <th className="py-3 px-4">Points</th>
                  <th className="py-3 px-4">Net PnL ($)</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-(--border) font-mono">
                {paginatedDailyEntries.map(([dateKey, data]) => {
                  const dayTrades = tradesByDate[dateKey] || [];
                  const wins = dayTrades.filter((t) => getTradePnL(t).profit > 0).length;
                  const losses = dayTrades.filter((t) => getTradePnL(t).profit < 0).length;
                  const isProfit = data.profit >= 0;

                  return (
                    <tr key={dateKey} className="hover:bg-(--panel-hover) transition-colors">
                      <td className="py-3.5 px-4 font-bold text-(--text)">{dateKey}</td>
                      <td className="py-3.5 px-4 text-(--muted)">{data.trades} trades</td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            isProfit
                              ? "bg-emerald-500/15 text-emerald-400"
                              : "bg-rose-500/15 text-rose-400"
                          }`}
                        >
                          {wins}W / {losses}L
                        </span>
                      </td>
                      <td className={`py-3.5 px-4 font-bold ${data.points >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                        {formatPoints(data.points)}
                      </td>
                      <td className={`py-3.5 px-4 font-black ${isProfit ? "text-emerald-400" : "text-rose-400"}`}>
                        {formatCurrency(data.profit)}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          onClick={() => {
                            setSelectedDayKey(dateKey);
                            setActiveTab("calendar");
                          }}
                          className="px-3 py-1 rounded-lg bg-blue-500/15 text-blue-400 hover:bg-blue-500/25 text-xs font-bold transition-all cursor-pointer"
                        >
                          View Day
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {journalTotalPages > 1 && (
            <div className="flex items-center justify-between pt-3 border-t border-(--border) text-xs text-(--muted)">
              <span>
                Page {journalPage} of {journalTotalPages} ({sortedDailyEntries.length} days)
              </span>
              <div className="flex items-center gap-2">
                <button
                  disabled={journalPage <= 1}
                  onClick={() => setJournalPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1 rounded bg-(--panel-hover) disabled:opacity-40 cursor-pointer"
                >
                  Prev
                </button>
                <button
                  disabled={journalPage >= journalTotalPages}
                  onClick={() => setJournalPage((p) => Math.min(journalTotalPages, p + 1))}
                  className="px-2.5 py-1 rounded bg-(--panel-hover) disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Individual Trade Details Modal */}
      {selectedTrade && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-(--panel) border border-(--border) p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-(--border)">
              <div>
                <h4 className="text-base font-bold text-(--text)">
                  Trade #{selectedTrade.ticket || selectedTrade.id?.slice(0, 8)}
                </h4>
                <p className="text-xs text-(--muted)">
                  {selectedTrade.symbol || "XAU/USD"} · {selectedTrade.direction} · {selectedTrade.status}
                </p>
              </div>
              <button
                onClick={() => setSelectedTrade(null)}
                className="p-1.5 rounded-lg hover:bg-(--panel-hover) text-(--muted) cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs font-mono">
              <div className="p-3 rounded-xl bg-(--pill-bg) border border-(--border)">
                <span className="text-(--muted) block text-[10px]">Entry Price</span>
                <span className="font-bold text-(--text)">${Number(selectedTrade.entry_price || 0).toFixed(2)}</span>
              </div>
              <div className="p-3 rounded-xl bg-(--pill-bg) border border-(--border)">
                <span className="text-(--muted) block text-[10px]">Exit Price</span>
                <span className="font-bold text-(--text)">${Number(selectedTrade.exit_price || 0).toFixed(2)}</span>
              </div>
              <div className="p-3 rounded-xl bg-(--pill-bg) border border-(--border)">
                <span className="text-(--muted) block text-[10px]">Stop Loss / Take Profit</span>
                <span className="font-bold text-(--text)">
                  {selectedTrade.stop_loss ?? selectedTrade.sl ?? "—"} / {selectedTrade.take_profit ?? selectedTrade.tp ?? "—"}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-(--pill-bg) border border-(--border)">
                <span className="text-(--muted) block text-[10px]">PnL</span>
                <span className={`font-bold ${getTradePnL(selectedTrade).profit >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                  {formatCurrency(getTradePnL(selectedTrade).profit)} ({formatPoints(getTradePnL(selectedTrade).points)})
                </span>
              </div>
            </div>

            {(selectedTrade.exit_reason || selectedTrade.reason) && (
              <div className="p-3 rounded-xl bg-(--pill-bg) border border-(--border) text-xs text-(--muted)">
                <strong className="text-(--text)">Reason: </strong>
                {selectedTrade.exit_reason || selectedTrade.reason}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
