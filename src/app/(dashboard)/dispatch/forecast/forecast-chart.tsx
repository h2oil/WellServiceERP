"use client";

import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

// Brand red family + slate grays for customer demand stacks; the supply line
// is near-black ink so it always reads above the bars.
const CUSTOMER_COLORS = [
  "#dc2626",
  "#475569",
  "#f87171",
  "#94a3b8",
  "#7f1d1d",
  "#334155",
  "#fca5a5",
  "#cbd5e1",
];
const SUPPLY_COLOR = "#0f172a";

export type ForecastChartPoint = {
  date: string; // YYYY-MM-DD
  label: string; // short axis label e.g. "28 Jul"
  full: string; // tooltip label e.g. "28 Jul 2026"
  available: number;
} & Record<string, number | string>;

/**
 * Daily crew demand (bars stacked by customer) vs available personnel (line).
 * X axis labels weekly (every 7th day).
 */
export function ForecastChart({
  data,
  customers,
}: {
  data: ForecastChartPoint[];
  customers: string[];
}) {
  return (
    <div className="h-80 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
          <XAxis
            dataKey="label"
            interval={6}
            tick={{ fontSize: 11, fill: "#64748b" }}
            tickLine={false}
            axisLine={{ stroke: "#cbd5e1" }}
          />
          <YAxis
            allowDecimals={false}
            tick={{ fontSize: 12, fill: "#64748b" }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            cursor={{ fill: "#f1f5f9" }}
            labelFormatter={(label, payload) => {
              const p = payload?.[0]?.payload as ForecastChartPoint | undefined;
              return p?.full ?? String(label);
            }}
            formatter={(value, name) => [`${Number(value)}`, String(name)]}
            contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: "#e2e8f0" }}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          {customers.map((customer, i) => (
            <Bar
              key={customer}
              dataKey={customer}
              name={customer}
              stackId="demand"
              fill={CUSTOMER_COLORS[i % CUSTOMER_COLORS.length]}
              maxBarSize={16}
            />
          ))}
          <Line
            dataKey="available"
            name="Available"
            type="stepAfter"
            stroke={SUPPLY_COLOR}
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 3 }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
