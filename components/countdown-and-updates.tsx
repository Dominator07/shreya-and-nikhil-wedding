"use client";

import { useEffect, useState } from "react";

const FIRST_EVENT_START = new Date("2027-02-02T11:00:00+05:30").getTime();
const timeParts = [
  ["days", "Days"],
  ["hours", "Hours"],
  ["minutes", "Minutes"],
  ["seconds", "Seconds"],
] as const;

function getCountdown(now: number) {
  const totalSeconds = Math.max(0, Math.floor((FIRST_EVENT_START - now) / 1000));
  return {
    days: Math.floor(totalSeconds / 86_400),
    hours: Math.floor((totalSeconds % 86_400) / 3_600),
    minutes: Math.floor((totalSeconds % 3_600) / 60),
    seconds: totalSeconds % 60,
  };
}

export function CountdownAndUpdates() {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const hasStarted = now !== null && now >= FIRST_EVENT_START;
  const countdown = now === null ? null : getCountdown(now);
  return <section className="countdown-panel" aria-label="Countdown to the wedding celebrations">
    <div className="countdown-copy"><p className="eyebrow">The countdown begins</p><h2>{hasStarted ? "Our celebrations are underway." : "Our celebrations are just a countdown away."}</h2><p>{hasStarted ? "Welcome to Grape County. We’re so glad you’re here." : "Two days together, just around the corner. We can’t wait to welcome you."}</p></div>
    {!hasStarted && <div className="countdown-clock" role="timer" aria-live="off">
      {timeParts.map(([key, label]) => <div className="countdown-unit" key={key}><strong>{countdown ? String(countdown[key]).padStart(2, "0") : "— —"}</strong><span>{label}</span></div>)}
    </div>}
  </section>;
}
