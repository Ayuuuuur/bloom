import type { ReactNode } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

// Checked for color-vision separation on Bloom's cream panels. Slots are assigned to
// fixed entities, so a filter never recolors a series.
export const colors = [
  "#3c7a45",
  "#c98a00",
  "#4d6fc4",
  "#d9693c",
  "#7b4fa3",
  "#d077a0",
  "#8a7a00",
];
export type Value = number | string | null;
export type Row = { label: string; values: Record<string, Value> };
export type Series = { key: string; label: string; color: string };
type Kind = "bars" | "ranking" | "stacked" | "line";

const ink = "#34372e";
const tick = { fontSize: 11, fill: "#5d5a4c" };
const compact = new Intl.NumberFormat("en", {
  notation: "compact",
  maximumFractionDigits: 1,
});
export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="glass analytics-panel">
      <h2>{title}</h2>
      {children}
    </section>
  );
}
export function Chart({
  title,
  note,
  rows,
  series = [{ key: "count", label: "Count", color: colors[0] }],
  kind = "bars",
  heading = "Period",
  empty,
  format = (value) => value.toLocaleString("en"),
  percent = false,
}: {
  title: string;
  note?: string;
  rows: Row[];
  series?: Series[];
  kind?: Kind;
  heading?: string;
  /** Shown instead of the chart when there is nothing to plot. */
  empty?: string | false;
  format?: (value: number | string) => string;
  percent?: boolean;
}) {
  if (empty)
    return (
      <Panel title={title}>
        <p>{empty}</p>
      </Panel>
    );
  const show = (value: Value) => (value === null ? "—" : format(value));
  // Numbers here only set the geometry. Labels keep the exact values from the API.
  const data = rows.map(({ label, values }) => ({
    label,
    ...Object.fromEntries(
      Object.entries(values).map(([key, value]) => [
        key,
        value === null ? null : Number(value),
      ]),
    ),
  }));
  const ranking = kind === "ranking";
  const margin = { top: 8, right: 26, left: 0, bottom: 4 };
  const measure = {
    type: "number" as const,
    tick,
    axisLine: false,
    tickLine: false,
    allowDecimals: false,
    domain: percent ? [0, 100] : undefined,
    tickFormatter: (value: number) => compact.format(value) + (percent ? "%" : ""),
  };
  const category = {
    type: "category" as const,
    dataKey: "label",
    tick,
    tickLine: false,
    stroke: "#b9ad96",
  };
  const shared = [
    <CartesianGrid
      key="grid"
      horizontal={!ranking}
      vertical={ranking}
      stroke="#e2dac8"
    />,
    ranking ? (
      <XAxis key="x" {...measure} />
    ) : (
      <XAxis key="x" {...category} minTickGap={24} />
    ),
    ranking ? (
      <YAxis key="y" {...category} width={105} interval={0} />
    ) : (
      <YAxis key="y" {...measure} width={48} />
    ),
    <Tooltip
      key="tooltip"
      cursor={kind === "line" ? { stroke: "#b9ad96" } : { fill: "#a3ad8333" }}
      content={({ active, label }) => {
        const row = active && rows.find((item) => item.label === label);
        return row ? (
          <div className="analytics-tooltip">
            <b>{label}</b>
            {series.map((item) => (
              <p key={item.key}>
                <i style={{ background: item.color }} />
                {item.label} <b>{show(row.values[item.key])}</b>
              </p>
            ))}
          </div>
        ) : null;
      }}
    />,
    series.length > 1 && (
      <Legend
        key="legend"
        itemSorter={null}
        iconSize={10}
        formatter={(value) => <span style={{ color: ink }}>{value}</span>}
      />
    ),
  ];
  return (
    <Panel title={title}>
      {note && <p>{note}</p>}
      <div className="analytics-chart" role="group" aria-label={title + " chart"}>
        <ResponsiveContainer
          width="100%"
          height={ranking ? 60 + rows.length * 32 : series.length > 2 ? 310 : 250}
        >
          {kind === "line" ? (
            <LineChart data={data} margin={margin} accessibilityLayer>
              {shared}
              {series.map((item) => (
                <Line
                  key={item.key}
                  dataKey={item.key}
                  name={item.label}
                  stroke={item.color}
                  strokeWidth={2}
                  dot={rows.length <= 12 ? { r: 4, fill: item.color } : false}
                  activeDot={{ r: 5 }}
                  isAnimationActive={false}
                />
              ))}
            </LineChart>
          ) : (
            <BarChart
              data={data}
              margin={margin}
              layout={ranking ? "vertical" : "horizontal"}
              barGap={2}
              accessibilityLayer
            >
              {shared}
              {series.map((item) => (
                <Bar
                  key={item.key}
                  dataKey={item.key}
                  name={item.label}
                  fill={item.color}
                  stackId={kind === "stacked" ? "all" : undefined}
                  stroke={kind === "stacked" ? "#fbf4e8" : undefined}
                  maxBarSize={28}
                  radius={kind === "stacked" ? 0 : ranking ? [0, 4, 4, 0] : [4, 4, 0, 0]}
                  isAnimationActive={false}
                />
              ))}
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
      <details>
        <summary>View chart data</summary>
        <div className="analytics-table-wrap">
          <table>
            <caption className="sr-only">{title}</caption>
            <thead>
              <tr>
                <th scope="col">{heading}</th>
                {series.map((item) => (
                  <th scope="col" key={item.key}>
                    {item.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label}>
                  <th scope="row">{row.label}</th>
                  {series.map((item) => (
                    <td key={item.key}>{show(row.values[item.key])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </Panel>
  );
}
export function Meter({
  label,
  detail,
  value,
}: {
  label: string;
  detail: string;
  value: number;
}) {
  return (
    <li className="analytics-meter">
      <span>
        <b>{label}</b> {value.toLocaleString("en")}%
      </span>
      <progress max={100} value={Math.min(100, value)} aria-label={label} />
      <small>{detail}</small>
    </li>
  );
}
