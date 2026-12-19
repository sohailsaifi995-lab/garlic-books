"use client";

import { useSyncExternalStore } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const short = (n: number) =>
  Math.abs(n) >= 1000 ? `₹${(n / 1000).toFixed(Math.abs(n) >= 10000 ? 0 : 1)}k` : `₹${Math.round(n)}`;

function subscribe(cb: () => void) {
  window.addEventListener("gb-charts", cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener("gb-charts", cb);
    window.removeEventListener("storage", cb);
  };
}

/** Card with a chart that can be hidden (remembered on this device). */
export function HideableChart({
  id,
  title,
  enabled,
  summary,
  children,
}: {
  id: string;
  title: string;
  enabled: boolean;
  summary: React.ReactNode;
  children: React.ReactNode;
}) {
  const key = "gb-hide-" + id;
  const hidden = useSyncExternalStore(
    subscribe,
    () => {
      try {
        return localStorage.getItem(key) === "1";
      } catch {
        return false;
      }
    },
    () => false,
  );
  const show = !hidden;
  const toggle = () => {
    try {
      localStorage.setItem(key, show ? "1" : "0");
    } catch {}
    window.dispatchEvent(new Event("gb-charts"));
  };
  const visible = enabled && show;
  return (
    <div className="card">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-[17px] font-bold">{title}</h2>
        {enabled && (
          <button onClick={toggle} className="no-print shrink-0 whitespace-nowrap px-2 py-1 text-sm font-semibold text-brand">
            {show ? "Hide graph" : "Show graph"}
          </button>
        )}
      </div>
      {visible ? children : <div className="text-sm text-muted">{summary}</div>}
    </div>
  );
}

export function MoneyBars({
  data,
  bars,
  height = 230,
  refLine,
  money = true,
}: {
  data: Record<string, string | number>[];
  bars: { key: string; name: string; color: string }[];
  height?: number;
  refLine?: { y: number; label: string };
  money?: boolean;
}) {
  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 18, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="#ece8de" />
          <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: "#e7e3d8" }} tick={{ fontSize: 12, fill: "#5b635e" }} />
          <YAxis
            width={48}
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 12, fill: "#5b635e" }}
            tickFormatter={(v: number) => (money ? short(v) : String(v))}
            domain={refLine ? ["dataMin - 5", "dataMax + 3"] : [0, "auto"]}
          />
          <Tooltip
            formatter={(v) => (money ? `₹${Number(v).toLocaleString("en-IN")}` : String(v))}
            cursor={{ fill: "rgba(31,90,61,.06)" }}
          />
          {bars.length > 1 && <Legend wrapperStyle={{ fontSize: 13 }} />}
          {refLine && (
            <ReferenceLine
              y={refLine.y}
              stroke="#b42318"
              strokeDasharray="5 4"
              label={{ value: refLine.label, position: "insideTopRight", fill: "#b42318", fontSize: 12 }}
            />
          )}
          {bars.map((b) => (
            <Bar key={b.key} dataKey={b.key} name={b.name} fill={b.color} radius={[6, 6, 0, 0]} maxBarSize={56} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
