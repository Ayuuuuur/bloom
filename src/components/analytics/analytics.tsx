"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Menu, ChartColumn } from "lucide-react";
import { Sidebar, sectionHref } from "@/components/layout/navigation";
import type { Range } from "@/modules/analytics/period";
import { Overview, Goals, Habits, Journal, Finance, type Data } from "./views";

const views = {
  overview: "Overview",
  goals: "Goals",
  habits: "Habits",
  journal: "Note",
  finance: "Finance",
} as const;
type Section = keyof typeof views;
type Filter = { period: string; from: string; to: string };
type Result = { [K in Section]: { section: K; range: Range; data: Data[K] } }[Section];
async function fetchView<K extends Section>(
  section: K,
  filter: Filter,
  signal: AbortSignal,
) {
  const params = new URLSearchParams({ period: filter.period });
  if (filter.period === "custom") {
    params.set("from", filter.from);
    params.set("to", filter.to);
  }
  const response = await fetch("/api/analytics/" + section + "?" + params, {
    signal,
    cache: "no-store",
  });
  if (response.status === 401) window.location.replace("/login");
  const body = await response.json();
  if (!response.ok) throw new Error(body.error);
  return { section, ...body.data } as Result;
}

export default function Analytics({ today }: { today: string }) {
  const [section, setSection] = useState<Section>("overview");
  const [filter, setFilter] = useState<Filter>({
    period: "month",
    from: today.slice(0, 7) + "-01",
    to: today,
  });
  const [draft, setDraft] = useState(filter);
  const [result, setResult] = useState<Result>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [menu, setMenu] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const next = await fetchView(section, filter, signal);
        if (!signal.aborted) setResult(next);
      } catch (error) {
        if (!signal.aborted) setError((error as Error).message);
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }
    void Promise.resolve().then(() => {
      if (!signal.aborted) return load();
    });
    return () => controller.abort();
  }, [section, filter]);
  return (
    <div className="bloom analytics">
      <Sidebar linksOnly close={() => setMenu(false)} show={() => {}} />
      <main className="analytics-main">
        <div className="analytics-banner">
          <button
            className="analytics-menu"
            aria-label="Open navigation"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            <Menu />
          </button>
          {menu && (
            <nav aria-label="Bloom sections" className="analytics-mobile">
              {["Dashboard", "Garden", "Habits", "Note", "Finance", "Analytics"].map(
                (label) => (
                  <Link
                    key={label}
                    href={sectionHref(label)}
                    onClick={() => setMenu(false)}
                  >
                    {label}
                  </Link>
                ),
              )}
            </nav>
          )}
          <small>
            <ChartColumn size={17} /> Bloom insights
          </small>
          <h1>Analytics</h1>
        </div>
        <div className="analytics-content">
          <nav className="analytics-tabs" aria-label="Analytics views">
            {Object.entries(views).map(([value, label]) => (
              <button
                key={value}
                aria-pressed={section === value}
                onClick={() => setSection(value as Section)}
              >
                {label}
              </button>
            ))}
          </nav>
          <form
            className="glass analytics-filter"
            onSubmit={(event) => {
              event.preventDefault();
              setFilter({ ...draft });
            }}
          >
            <label>
              Period
              <select
                className="field"
                value={draft.period}
                onChange={(event) => {
                  const next = { ...draft, period: event.target.value };
                  setDraft(next);
                  if (next.period !== "custom") setFilter(next);
                }}
              >
                <option value="week">This week</option>
                <option value="month">This month</option>
                <option value="year">This year</option>
                <option value="custom">Custom range</option>
              </select>
            </label>
            {draft.period === "custom" && (
              <>
                <label>
                  From
                  <input
                    className="field"
                    type="date"
                    value={draft.from}
                    max={draft.to || today}
                    required
                    onChange={(event) => setDraft({ ...draft, from: event.target.value })}
                  />
                </label>
                <label>
                  To
                  <input
                    className="field"
                    type="date"
                    value={draft.to}
                    min={draft.from}
                    max={today}
                    required
                    onChange={(event) => setDraft({ ...draft, to: event.target.value })}
                  />
                </label>
                <button className="action">Apply range</button>
              </>
            )}
          </form>
          {error ? (
            <p role="alert">{error}</p>
          ) : loading || !result || result.section !== section ? (
            <div className="analytics-loading" role="status">
              <p>Loading analytics…</p>
              <span className="glass" />
              <span className="glass" />
            </div>
          ) : (
            <div className="analytics-results">
              <p className="analytics-range">
                {result.range.from} to {result.range.to}
              </p>
              {result.section === "overview" ? (
                <Overview data={result.data} range={result.range} />
              ) : result.section === "goals" ? (
                <Goals data={result.data} range={result.range} />
              ) : result.section === "habits" ? (
                <Habits data={result.data} range={result.range} />
              ) : result.section === "journal" ? (
                <Journal data={result.data} range={result.range} />
              ) : (
                <Finance data={result.data} range={result.range} />
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
