"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Menu, Plus, Star, Lock } from "lucide-react";
import { Sidebar, sectionHref } from "@/components/layout/navigation";
import type { Entry, listEntries } from "@/modules/journal/service";
import { Editor } from "./editor";
import { formatDay, TimelineView, type Timeline } from "./timeline";

type List = Awaited<ReturnType<typeof listEntries>>;
const tabs = ["Entries", "Favorites", "Calendar", "Mood history"] as const;
type Tab = (typeof tabs)[number];
async function api<T>(
  path: string,
  method = "GET",
  data?: object,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch("/api/journal" + path, {
    method,
    signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    cache: "no-store",
  });
  if (response.status === 401) window.location.replace("/login");
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result.data;
}
export default function Journal({ today }: { today: string }) {
  const [tab, setTab] = useState<Tab>("Entries");
  const [filters, setFilters] = useState({ q: "", from: "", to: "" });
  const [page, setPage] = useState(1);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [list, setList] = useState<List>();
  const [timeline, setTimeline] = useState<Timeline>([]);
  const [entry, setEntry] = useState<Entry>();
  const [screen, setScreen] = useState<"list" | "read" | "edit" | "new">("list");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [revision, reload] = useState(0);
  const [menu, setMenu] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(page) });
    for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
    if (tab === "Favorites") params.set("favorite", "true");
    async function load() {
      setLoading(true);
      setError("");
      try {
        if (tab === "Calendar" || tab === "Mood history") {
          setTimeline(
            await api<Timeline>(
              tab === "Calendar" ? "/calendar?month=" + month : "/moods?month=" + month,
              "GET",
              undefined,
              controller.signal,
            ),
          );
        } else
          setList(await api<List>("?" + params, "GET", undefined, controller.signal));
      } catch (e) {
        if (!controller.signal.aborted) setError((e as Error).message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) return load();
    });
    return () => controller.abort();
  }, [tab, filters, page, month, revision]);

  async function act(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function back() {
    setScreen("list");
    setError("");
  }
  function openDay(date: string) {
    setFilters({ q: "", from: date, to: date });
    setTab("Entries");
    setPage(1);
  }
  function shift(direction: number) {
    const next = new Date(month + "-01");
    next.setUTCMonth(next.getUTCMonth() + direction);
    const value = next.toISOString().slice(0, 7);
    if (/^([1-9]\d{3})-\d{2}$/.test(value)) setMonth(value);
  }
  return (
    <div className="bloom journal">
      <Sidebar show={() => {}} close={() => setMenu(false)} linksOnly />
      <main className="journal-main">
        <div className="journal-banner">
          <button
            className="journal-menu"
            aria-label="Open navigation"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            <Menu />
          </button>
          {menu && (
            <nav className="journal-mobile" aria-label="Bloom sections">
              {["Dashboard", "Garden", "Habits", "Note", "Finance", "Analytics"].map(
                (name) => (
                  <Link
                    href={sectionHref(name)}
                    key={name}
                    onClick={() => setMenu(false)}
                  >
                    {name}
                  </Link>
                ),
              )}
            </nav>
          )}
          <small>
            <Lock size={14} /> Private notes
          </small>
          <h1>Your notes</h1>
          <button
            className="action"
            disabled={busy}
            onClick={() => {
              setScreen("new");
              setError("");
              setNotice("");
            }}
          >
            <Plus size={18} /> New entry
          </button>
        </div>
        <div className="journal-content">
          {error && (
            <p role="alert" className="journal-message">
              {error}
            </p>
          )}
          {notice && (
            <p role="status" className="journal-message">
              {notice}
            </p>
          )}
          {screen !== "list" ? (
            <section className="glass journal-surface">
              <button className="underline" disabled={busy} onClick={back}>
                Back to notes
              </button>
              {screen === "edit" || screen === "new" ? (
                <Editor
                  key={screen === "edit" ? entry?.id : "new"}
                  entry={screen === "edit" ? entry : undefined}
                  today={today}
                  busy={busy}
                  onSave={(body) =>
                    void act(async () => {
                      const saved = await api<Entry>(
                        screen === "edit" ? "/" + entry?.id : "",
                        screen === "edit" ? "PATCH" : "POST",
                        body,
                      );
                      setEntry(saved);
                      openDay(saved.entryDate);
                      setScreen("read");
                      setNotice("Entry saved.");
                      reload((n) => n + 1);
                    })
                  }
                />
              ) : (
                entry && (
                  <article className="journal-entry">
                    <div className="journal-row">
                      <p>
                        {formatDay(entry.entryDate)} · {entry.mood}
                      </p>
                      <button
                        aria-label={
                          entry.isFavorite ? "Remove favorite" : "Mark favorite"
                        }
                        aria-pressed={entry.isFavorite}
                        disabled={busy}
                        onClick={() =>
                          void act(async () => {
                            setEntry(
                              await api<Entry>("/" + entry.id, "PATCH", {
                                isFavorite: !entry.isFavorite,
                              }),
                            );
                            reload((n) => n + 1);
                          })
                        }
                      >
                        <Star fill={entry.isFavorite ? "currentColor" : "none"} />
                      </button>
                    </div>
                    <h2>{entry.title}</h2>
                    <p className="journal-text">{entry.content}</p>
                    <div className="mood-options">
                      {entry.tags.map((tag) => (
                        <span key={tag.id} className="journal-pill">
                          {tag.name}
                        </span>
                      ))}
                    </div>
                    <div className="journal-row">
                      <button
                        className="action"
                        disabled={busy}
                        onClick={() => setScreen("edit")}
                      >
                        Edit entry
                      </button>
                      <button
                        disabled={busy}
                        className="underline"
                        onClick={() => {
                          if (confirm("Delete this entry permanently?"))
                            void act(async () => {
                              await api("/" + entry.id, "DELETE");
                              setEntry(undefined);
                              back();
                              setPage(1);
                              reload((n) => n + 1);
                              setNotice("Entry deleted.");
                            });
                        }}
                      >
                        Delete entry
                      </button>
                    </div>
                  </article>
                )
              )}
            </section>
          ) : (
            <>
              <nav className="journal-tabs" aria-label="Journal views">
                {tabs.map((item) => (
                  <button
                    key={item}
                    aria-pressed={item === tab}
                    onClick={() => {
                      setTab(item);
                      setPage(1);
                    }}
                  >
                    {item}
                  </button>
                ))}
              </nav>
              {(tab === "Entries" || tab === "Favorites") && (
                <form
                  key={JSON.stringify(filters)}
                  className="glass journal-filters"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const form = new FormData(event.currentTarget);
                    setFilters({
                      q: String(form.get("q")),
                      from: String(form.get("from")),
                      to: String(form.get("to")),
                    });
                    setPage(1);
                  }}
                >
                  <label>
                    Search
                    <input
                      className="field"
                      type="search"
                      name="q"
                      defaultValue={filters.q}
                      maxLength={150}
                      placeholder="Title, reflection, or tag"
                    />
                  </label>
                  <label>
                    From
                    <input
                      className="field"
                      name="from"
                      type="date"
                      defaultValue={filters.from}
                    />
                  </label>
                  <label>
                    To
                    <input
                      className="field"
                      name="to"
                      type="date"
                      defaultValue={filters.to}
                    />
                  </label>
                  <button className="action">Apply</button>
                  <button
                    type="button"
                    className="underline"
                    onClick={() => {
                      setFilters({ q: "", from: "", to: "" });
                      setPage(1);
                    }}
                  >
                    Clear
                  </button>
                </form>
              )}
              {loading ? (
                <p role="status">Loading notes…</p>
              ) : (
                !error &&
                (tab === "Calendar" || tab === "Mood history" ? (
                  <TimelineView
                    mode={tab}
                    month={month}
                    shift={shift}
                    records={timeline}
                    openDay={openDay}
                  />
                ) : (
                  <>
                    <div className="journal-grid">
                      {list?.entries.map((item) => (
                        <button
                          key={item.id}
                          className="glass journal-card"
                          disabled={busy}
                          onClick={() =>
                            void act(async () => {
                              setEntry(await api<Entry>("/" + item.id));
                              setScreen("read");
                            })
                          }
                        >
                          <span className="journal-row">
                            <small>{formatDay(item.entryDate)}</small>
                            {item.isFavorite && (
                              <Star size={16} fill="currentColor" aria-label="Favorite" />
                            )}
                          </span>
                          <strong>{item.title}</strong>
                          <span>
                            {item.mood}
                            {item.tags.length
                              ? " · " + item.tags.map((tag) => tag.name).join(", ")
                              : ""}
                          </span>
                        </button>
                      ))}
                    </div>
                    {!list?.entries.length && (
                      <p>
                        {tab === "Favorites"
                          ? "No matching favorites."
                          : "No matching entries."}
                      </p>
                    )}
                    <div className="journal-row journal-pages">
                      <button disabled={page === 1} onClick={() => setPage(page - 1)}>
                        Previous
                      </button>
                      <span>Page {page}</span>
                      <button disabled={!list?.hasMore} onClick={() => setPage(page + 1)}>
                        Next
                      </button>
                    </div>
                  </>
                ))
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
