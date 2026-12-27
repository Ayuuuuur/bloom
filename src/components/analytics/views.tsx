import { useState } from "react";
import type * as api from "@/modules/analytics/service";
import { dates, grain, type Range } from "@/modules/analytics/period";
import { moods } from "@/validations/journal";
import { Chart, Meter, Panel, colors, type Row } from "./charts";

export type Data = {
  [K in "overview" | "goals" | "habits" | "journal" | "finance"]: Awaited<
    ReturnType<(typeof api)[K]>
  >;
};
type Props<K extends keyof Data> = { data: Data[K]; range: Range };

const percent = (value: number | null) => (value === null ? "—" : value + "%");
// Intl formats decimal strings exactly, without converting them to a float first.
const money = (amount: string | number, currency: string) =>
  new Intl.NumberFormat("en", {
    style: "currency",
    currency,
    currencyDisplay: "code",
    maximumFractionDigits: 4,
  }).format(amount as number);
const count = (rows: { label: string; count: number }[]): Row[] =>
  rows.map(({ label, count }) => ({ label, values: { count } }));
const stageNames: Record<string, string> = {
  Seed: "Seed",
  Sprout: "Small sprout",
  Growing: "Growing plant",
  Developing: "Developing flower",
  Blooming: "Fully blooming",
};
const every = { daily: "day", weekly: "week, labeled by its Monday", monthly: "month" };
const per = (range: Range) => "Grouped by " + every[grain(range)] + ".";

function Metrics({
  items,
  wide = false,
}: {
  items: [string, number | string, string?][];
  wide?: boolean;
}) {
  return (
    <dl className={wide ? "analytics-metrics wide" : "analytics-metrics"}>
      {items.map(([label, value, note]) => (
        <div className="glass" key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
          {note && <small>{note}</small>}
        </div>
      ))}
    </dl>
  );
}
function Stages({ stages }: { stages: Data["goals"]["stages"] }) {
  const empty = stages.every((row) => !row.count);
  return (
    <Chart
      title="Plant growth distribution"
      heading="Stage"
      kind="ranking"
      series={[{ key: "count", label: "Plants", color: colors[0] }]}
      rows={stages.map((row) => ({
        label: stageNames[row.stage],
        values: { count: row.count },
      }))}
      empty={empty && "No plants yet. Plant a goal to see it grow here."}
    />
  );
}
export function Overview({ data, range }: Props<"overview">) {
  const { goals, habits, journal } = data;
  return (
    <>
      <p>
        Each area keeps its own measure. Bloom does not combine them into a single life
        score.
      </p>
      <h2>Personal growth</h2>
      <Stages stages={goals.stages} />
      <h2>Goal progress</h2>
      <Metrics
        items={[
          ["Average progress", percent(goals.average), `Across ${goals.total} goals`],
          ["Active goals", goals.active],
          [
            "Completed goals",
            goals.completed,
            `${goals.completedInRange} finished in this range`,
          ],
          ["Goal check-ins", goals.checkIns, "In this range"],
        ]}
      />
      <h2>Habit consistency</h2>
      <Metrics
        items={[
          [
            "Completion rate",
            percent(habits.rate),
            `${habits.credited} of ${habits.target} targeted check-ins`,
          ],
          ["Habit check-ins", habits.checkIns, "In this range"],
        ]}
      />
      <h2>Note activity</h2>
      <Metrics
        items={[
          ["Entries", journal.total, "In this range"],
          ["Days written", journal.daysWritten, `Of ${dates(range).length} days`],
        ]}
      />
      <h2>Financial overview</h2>
      {data.finance.length ? (
        data.finance.map((row) => <CashMetrics key={row.currency} row={row} />)
      ) : (
        <Panel title="No transactions">
          <p>No transactions in this range.</p>
        </Panel>
      )}
    </>
  );
}
export function Goals({ data, range }: Props<"goals">) {
  return (
    <>
      <p>
        Totals are as of {range.to} and leave out archived goals. Progress is credited
        days divided by the goal’s current duration.
      </p>
      <Metrics
        items={[
          ["Total goals", data.total],
          ["Active goals", data.active],
          [
            "Completed goals",
            data.completed,
            `${data.completedInRange} finished in this range`,
          ],
          ["Average progress", percent(data.average)],
          ["Completion rate", percent(data.rate), "Completed ÷ total goals"],
        ]}
      />
      <Chart
        title="Progress over time"
        note={per(range) + " A newly planted goal starts at 0% and lowers the average."}
        kind="line"
        percent
        format={(value) => value + "%"}
        series={[{ key: "average", label: "Average progress", color: colors[0] }]}
        rows={data.progress.map(({ label, average }) => ({ label, values: { average } }))}
        empty={!data.total && "No goals had started by the end of this range."}
      />
      <Chart
        title="Goal check-ins"
        note={per(range)}
        rows={count(data.activity)}
        series={[{ key: "count", label: "Check-ins", color: colors[0] }]}
        empty={!data.checkIns && "No goal check-ins in this range."}
      />
      <Stages stages={data.stages} />
    </>
  );
}
function Heatmap({ data, range }: Props<"habits">) {
  const byDay = new Map(data.days.map((row) => [row.date, row.count]));
  const days = dates(range);
  // Four shades span one check-in up to the busiest day, or four if that is higher.
  const top = Math.max(4, ...data.days.map((row) => row.count));
  const level = (total: number) => Math.ceil((4 * total) / top);
  const shades = [1, 2, 3, 4].map((shade) => {
    const [low, high] = [
      Math.floor((top * (shade - 1)) / 4) + 1,
      Math.floor((top * shade) / 4),
    ];
    return low === high ? `${low}` : `${low}–${high}`;
  });
  const offset = (new Date(range.from).getUTCDay() + 6) % 7;
  if (!data.days.length)
    return (
      <Panel title="Habit completion heatmap">
        <p>No habit check-ins in this range.</p>
      </Panel>
    );
  return (
    <Panel title="Habit completion heatmap">
      <p>One square per day. Each column runs Monday to Sunday.</p>
      <div className="analytics-heatmap" aria-hidden="true">
        {Array.from({ length: offset }, (_, i) => (
          <span key={i} />
        ))}
        {days.map((date) => {
          const total = byDay.get(date) ?? 0;
          return (
            <span
              key={date}
              data-level={level(total)}
              title={`${date}: ${total} check-ins`}
            />
          );
        })}
      </div>
      <div className="analytics-scale" aria-hidden="true">
        {["0", ...shades].map((label, shade) => (
          <span key={label}>
            <i data-level={shade} /> {label}
          </span>
        ))}
        check-ins
      </div>
      <details>
        <summary>View daily counts</summary>
        <div className="analytics-table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Check-ins</th>
              </tr>
            </thead>
            <tbody>
              {data.days.map((row) => (
                <tr key={row.date}>
                  <th scope="row">{row.date}</th>
                  <td>{row.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>Days without a check-in are not listed.</p>
        </div>
      </details>
    </Panel>
  );
}
const pageSize = 10;
function Ranking({ data, range }: Props<"habits">) {
  const [page, setPage] = useState(0);
  const last = Math.max(0, Math.ceil(data.items.length / pageSize) - 1);
  const runs = (value: number | null, frequency: string) =>
    value === null
      ? "—"
      : `${value} ${frequency === "DAILY" ? "day" : "week"}${value === 1 ? "" : "s"}`;
  return (
    <Panel title="Most consistent habits and streaks">
      {data.items.length ? (
        <>
          <p>
            Ranked by completion rate in this range. Streaks use the full history up to{" "}
            {range.to}. The current day or week stays open until it ends.
          </p>
          <div className="analytics-table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Habit</th>
                  <th scope="col">Completion rate</th>
                  <th scope="col">Current streak</th>
                  <th scope="col">Longest streak</th>
                </tr>
              </thead>
              <tbody>
                {data.items.slice(page * pageSize, (page + 1) * pageSize).map((row) => (
                  <tr key={row.id}>
                    <th scope="row">
                      {row.title}
                      {row.archived && " (archived)"}
                    </th>
                    <td>
                      {row.rate}% ({row.credited}/{row.target})
                    </td>
                    <td>{runs(row.current, row.frequency)}</td>
                    <td>{runs(row.longest, row.frequency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {last > 0 && (
            <div className="analytics-pages">
              <button
                className="action"
                disabled={!page}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </button>
              <span>
                Page {page + 1} of {last + 1}
              </span>
              <button
                className="action"
                disabled={page === last}
                onClick={() => setPage(page + 1)}
              >
                Next
              </button>
            </div>
          )}
        </>
      ) : (
        <p>No habits were scheduled in this range.</p>
      )}
    </Panel>
  );
}
export function Habits({ data, range }: Props<"habits">) {
  const empty = !data.checkIns && "No habit check-ins in this range.";
  const series = [{ key: "count", label: "Check-ins", color: colors[0] }];
  return (
    <>
      <p>
        Daily habits count each day in the range, including today. Weekly habits count
        every whole Monday to Sunday week the range touches, including the current one.
      </p>
      <Metrics
        items={[
          [
            "Overall completion rate",
            percent(data.rate),
            `${data.credited} of ${data.target} targeted check-ins`,
          ],
          ["Check-ins", data.checkIns, "In this range"],
          ["Habits measured", data.items.length],
        ]}
      />
      <Heatmap data={data} range={range} />
      <Ranking key={range.from + range.to} data={data} range={range} />
      <Chart
        title="Weekly activity"
        note="Labeled by each week’s Monday."
        series={series}
        rows={count(data.weekly)}
        empty={empty}
      />
      <Chart
        title="Monthly activity"
        series={series}
        rows={count(data.monthly)}
        empty={empty}
      />
    </>
  );
}
export function Journal({ data, range }: Props<"journal">) {
  const empty = !data.total && "No notes in this range.";
  const series = [{ key: "count", label: "Entries", color: colors[0] }];
  return (
    <>
      <p>
        Moods are the ones you chose for each entry. These charts only count them and make
        no judgment about your wellbeing.
      </p>
      <Metrics
        items={[
          ["Entries", data.total, "In this range"],
          ["Days written", data.daysWritten, `Of ${dates(range).length} days`],
          ["Entries per week", data.perWeek, "Entries ÷ days × 7"],
        ]}
      />
      {grain(range) !== "monthly" && (
        <Chart
          title="Entry frequency"
          note={per(range)}
          series={series}
          rows={count(data.frequency)}
          empty={empty}
        />
      )}
      <Chart
        title="Entries per month"
        series={series}
        rows={count(data.monthly)}
        empty={empty}
      />
      <Chart
        title="Mood distribution"
        kind="ranking"
        heading="Mood"
        series={series}
        rows={data.distribution.map((row) => ({
          label: row.mood,
          values: { count: row.count },
        }))}
        empty={empty}
      />
      <Chart
        title="Moods over time"
        note={per(range)}
        kind="stacked"
        series={moods.map((mood, i) => ({ key: mood, label: mood, color: colors[i] }))}
        rows={data.trends.map(({ label, moods }) => ({ label, values: moods }))}
        empty={empty}
      />
    </>
  );
}
function CashMetrics({ row }: { row: Data["finance"]["summary"][number] }) {
  return (
    <Metrics
      wide
      items={[
        [row.currency + " income", money(row.income, row.currency)],
        [row.currency + " expenses", money(row.expenses, row.currency)],
        [row.currency + " net", money(row.net, row.currency), "Income − expenses"],
      ]}
    />
  );
}
export function Finance({ data, range }: Props<"finance">) {
  const { categories, budgets, savings, subscriptions } = data;
  return (
    <>
      <p>
        Currencies are always shown separately and never converted. Transactions dated
        after today are left out.
      </p>
      {!data.summary.length && (
        <Panel title="Income and expenses">
          <p>No transactions in this range.</p>
        </Panel>
      )}
      {data.summary.map((row) => {
        const { currency } = row;
        const format = (value: number | string) => money(value, currency);
        const spending = categories.filter((item) => item.currency === currency);
        const monthly = new Map(
          data.monthly
            .filter((item) => item.currency === currency)
            .map((item) => [item.month, item]),
        );
        const periods = [...new Set(dates(range).map((date) => date.slice(0, 7)))];
        return (
          <div className="analytics-group" key={currency}>
            <h2>{currency}</h2>
            <CashMetrics row={row} />
            <Chart
              title={currency + " income and spending by month"}
              note="Months at the edge of the range include only the selected days."
              format={format}
              series={[
                { key: "income", label: "Income", color: colors[0] },
                { key: "expenses", label: "Expenses", color: colors[1] },
              ]}
              rows={periods.map((label) => ({
                label,
                values: {
                  income: monthly.get(label)?.income ?? "0",
                  expenses: monthly.get(label)?.expenses ?? "0",
                },
              }))}
            />
            <Chart
              title={currency + " spending by category"}
              kind="ranking"
              heading="Category"
              format={format}
              series={[{ key: "amount", label: "Expenses", color: colors[1] }]}
              rows={spending.map((item) => ({
                label: item.category,
                values: { amount: item.amount },
              }))}
              empty={!spending.length && `No ${currency} expenses in this range.`}
            />
          </div>
        );
      })}
      <Panel title="Budget utilization">
        <p>Compares each full monthly limit with that whole month’s spending.</p>
        {budgets.length ? (
          <ul className="analytics-meters">
            {budgets.map((row) => (
              <Meter
                key={row.id}
                label={`${row.category} · ${row.month}`}
                value={row.used}
                detail={`${money(row.spent, row.currency)} of ${money(row.limit, row.currency)}${row.used > 100 ? " · over budget" : ""}`}
              />
            ))}
          </ul>
        ) : (
          <p>No budgets for these months.</p>
        )}
      </Panel>
      <Panel title="Savings progress">
        <p>All contributions up to {range.to}.</p>
        {savings.length ? (
          <ul className="analytics-meters">
            {savings.map((row) => (
              <Meter
                key={row.id}
                label={row.name}
                value={row.progress}
                detail={`${money(row.saved, row.currency)} of ${money(row.target, row.currency)}`}
              />
            ))}
          </ul>
        ) : (
          <p>No savings goals yet.</p>
        )}
      </Panel>
      <Panel title="Recurring subscription costs">
        <p>
          Subscriptions active right now, whatever the date filter. The monthly average is
          (weekly × 52 + monthly × 12 + yearly) ÷ 12.
        </p>
        {subscriptions.length ? (
          <div className="analytics-table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Currency</th>
                  <th scope="col">Active</th>
                  <th scope="col">Billed weekly</th>
                  <th scope="col">Billed monthly</th>
                  <th scope="col">Billed yearly</th>
                  <th scope="col">Monthly average</th>
                </tr>
              </thead>
              <tbody>
                {subscriptions.map((row) => (
                  <tr key={row.currency}>
                    <th scope="row">{row.currency}</th>
                    <td>{row.subscriptions}</td>
                    <td>{money(row.weekly, row.currency)}</td>
                    <td>{money(row.monthly, row.currency)}</td>
                    <td>{money(row.yearly, row.currency)}</td>
                    <td>{money(row.perMonth, row.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>No active subscriptions.</p>
        )}
      </Panel>
    </>
  );
}
