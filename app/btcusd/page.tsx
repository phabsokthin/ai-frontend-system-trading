"use client";

import { useEffect, useState } from "react";
import { Bell, CalendarDays } from "lucide-react";
import BtcTradingView from "../components/BtcTradingView";
import GoogleTranslate from "../components/GoogleTranslate";

export default function BtcUsdPage() {
  const [todayLabel, setTodayLabel] = useState<string>("");

  useEffect(() => {
    setTodayLabel(
      new Date().toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    );
  }, []);

  return (
    <div id="overview" className="space-y-6">
      <header className="topbar">
        <div>
          <div className="breadcrumb">Workspace / BTC/USD</div>
          <h1>BTC/USD Live Chart & AI Analysis</h1>
        </div>

        <div className="topbar-actions">
          <GoogleTranslate variant="topbar" />

          <button className="icon-button" aria-label="Notifications">
            <Bell size={19} />
            <span className="notification-dot" />
          </button>
          <div className="date-display">
            <CalendarDays size={17} />
            {todayLabel}
          </div>
        </div>
      </header>

      <section className="w-full min-w-0 max-w-full">
        <BtcTradingView />
      </section>
    </div>
  );
}
