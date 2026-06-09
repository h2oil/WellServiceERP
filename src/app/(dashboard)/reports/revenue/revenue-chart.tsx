"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

// Brand red first, then ink grays for additional currencies.
const COLORS = ["#dc2626", "#334155", "#94a3b8", "#cbd5e1"];

export type RevenueChartPoint = { label: string } & Record<string, number | string>;

/**
 * Stacked monthly bar chart of invoiced totals, one series per currency
 * (amounts stay in their native currency — the stack is an indicative mix).
 */
export function RevenueChart({
  data,
  currencies,
}: {
  data: RevenueChartPoint[];
  currencies: string[];
}) {
  return (
    <div className="h-80 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 12, fill: "#64748b" }}
            tickLine={false}
            axisLine={{ stroke: "#cbd5e1" }}
          />
          <YAxis
            tick={{ fontSize: 12, fill: "#64748b" }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 1000)}k` : `${v}`)}
          />
          <Tooltip
            cursor={{ fill: "#f1f5f9" }}
            formatter={(value, name) => [
              Number(value).toLocaleString("en-GB", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              }),
              String(name),
            ]}
            contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: "#e2e8f0" }}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          {currencies.map((ccy, i) => (
            <Bar
              key={ccy}
              dataKey={ccy}
              name={ccy}
              stackId="revenue"
              fill={COLORS[i % COLORS.length]}
              maxBarSize={48}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
