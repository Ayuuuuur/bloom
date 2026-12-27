"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Menu, Plus, Wallet } from "lucide-react";
import { Sidebar, sectionHref } from "@/components/layout/navigation";
import { Editor, labels, type Category, type Draft, type RecordItem } from "./editor";

const sections = {
  overview: "Overview",
  transactions: "Transactions",
  budgets: "Budgets",
  savings: "Savings goals",
  subscriptions: "Subscriptions",
} as const;
type Section = keyof typeof sections;
type Totals = { currency: string; income: string; expenses: string; balance: string };
async function request<T>(
  path: string,
  method = "GET",
  body?: object,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch("/api/finance/" + path, {
    method,
    signal,
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
  });
  if (response.status === 401) window.location.replace("/login");
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result.data;
}
const date = (value?: string | null) => value?.slice(0, 10);
const money = (amount: string | undefined, currency?: string) =>
  [amount ?? "0", currency].filter(Boolean).join(" ");

export default function Finance({ today }: { today: string }) {
  const [section, setSection] = useState<Section>("overview");
  const [month, setMonth] = useState(today.slice(0, 7));
  const [filters, setFilters] = useState("");
  const [page, setPage] = useState(1);
  const [more, setMore] = useState(false);
  const [records, setRecords] = useState<RecordItem[]>([]);
  const [totals, setTotals] = useState<Totals[]>([]);
  const [progress, setProgress] = useState<{
    budgets: RecordItem[];
    savings: RecordItem[];
  }>({ budgets: [], savings: [] });
  const [categories, setCategories] = useState<Category[]>([]);
  const [draft, setDraft] = useState<Draft>();
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [menu, setMenu] = useState(false);
  const [version, refresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const options = await request<Category[]>("categories", "GET", undefined, signal);
        if (signal.aborted) return;
        setCategories(options);
        if (section === "overview") {
          const [data, budgets, savings] = await Promise.all([
            request<Totals[]>("overview?month=" + month, "GET", undefined, signal),
            request<RecordItem[]>("budgets?month=" + month, "GET", undefined, signal),
            request<RecordItem[]>("savings", "GET", undefined, signal),
          ]);
          if (!signal.aborted) {
            setTotals(data);
            setProgress({ budgets, savings });
          }
        } else if (section === "transactions") {
          const data = await request<{ items: RecordItem[]; hasMore: boolean }>(
            "transactions?page=" + page + filters,
            "GET",
            undefined,
            signal,
          );
          if (!signal.aborted) {
            setRecords(data.items);
            setMore(data.hasMore);
          }
        } else {
          const data = await request<RecordItem[]>(
            section + (section === "budgets" ? "?month=" + month : ""),
            "GET",
            undefined,
            signal,
          );
          if (!signal.aborted) setRecords(data);
        }
      } catch (err) {
        if (!signal.aborted) setError((err as Error).message);
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }
    void Promise.resolve().then(() => {
      if (!signal.aborted) return load();
    });
    return () => controller.abort();
  }, [section, month, page, filters, version]);
  async function mutate(
    path: string,
    method: string,
    payload?: object,
    after?: () => void,
  ) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await request(path, method, payload);
      setDraft(undefined);
      after?.();
      setNotice("Changes saved.");
      refresh((n) => n + 1);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function save(payload: object) {
    if (!draft) return;
    if (draft.kind === "contributions") {
      void mutate("savings/" + draft.item?.id + "/contributions", "POST", payload);
      return;
    }
    const kind = draft.kind;
    void mutate(
      kind + (draft.item ? "/" + draft.item.id : ""),
      draft.item ? "PATCH" : "POST",
      payload,
      () => {
        if (kind !== "categories") {
          setSection(kind);
          setPage(1);
          if (kind === "transactions") setFilters("");
          if (kind === "budgets" && "month" in payload) setMonth(String(payload.month));
        }
      },
    );
  }
  const actions = (item: RecordItem, kind: Exclude<Section, "overview">) => (
    <div className="finance-row">
      <button
        disabled={busy}
        onClick={() => {
          setError("");
          setDraft({ kind, item });
        }}
      >
        Edit
      </button>
      <button
        disabled={busy}
        onClick={() => {
          if (
            confirm(
              "Delete this " +
                labels[kind] +
                "?" +
                (kind === "savings"
                  ? " Its contribution history will also be deleted."
                  : ""),
            )
          )
            void mutate(kind + "/" + item.id, "DELETE", undefined, () => setPage(1));
        }}
      >
        Delete
      </button>
    </div>
  );
  return (
    <div className="bloom finance">
      <Sidebar linksOnly show={() => {}} close={() => setMenu(false)} />
      <main className="finance-main">
        <div className="finance-banner">
          <button
            className="finance-menu"
            aria-label="Open navigation"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            <Menu />
          </button>
          {menu && (
            <nav className="finance-mobile" aria-label="Bloom sections">
              {["Dashboard", "Garden", "Habits", "Note", "Finance", "Analytics"].map(
                (name) => (
                  <Link
                    key={name}
                    href={sectionHref(name)}
                    onClick={() => setMenu(false)}
                  >
                    {name}
                  </Link>
                ),
              )}
            </nav>
          )}
          <small>
            <Wallet size={16} /> Personal finance
          </small>
          <h1>Your finances</h1>
          <button
            className="action"
            disabled={busy}
            onClick={() => {
              setError("");
              setDraft({ kind: "transactions" });
            }}
          >
            <Plus size={18} /> Add transaction
          </button>
        </div>
        <div className="finance-content">
          <nav className="finance-tabs" aria-label="Finance views">
            {Object.entries(sections).map(([key, label]) => (
              <button
                key={key}
                aria-pressed={key === section}
                onClick={() => {
                  setSection(key as Section);
                  setPage(1);
                }}
              >
                {label}
              </button>
            ))}
          </nav>
          {notice && <p role="status">{notice}</p>}
          {error && !draft && <p role="alert">{error}</p>}
          <div className="finance-toolbar">
            {(section === "overview" || section === "budgets") && (
              <label>
                Period
                <input
                  className="field"
                  aria-label="Period"
                  type="month"
                  value={month}
                  onChange={(e) => {
                    if (e.target.value) setMonth(e.target.value);
                  }}
                />
              </label>
            )}
            {section !== "overview" && section !== "transactions" && (
              <button
                className="action"
                disabled={busy}
                onClick={() => {
                  setError("");
                  setDraft({ kind: section });
                }}
              >
                Add {labels[section]}
              </button>
            )}
            {section === "transactions" && (
              <button
                disabled={busy}
                className="action"
                onClick={() => {
                  setError("");
                  setDraft({ kind: "categories" });
                }}
              >
                Add category
              </button>
            )}
          </div>
          {section === "transactions" && (
            <form
              className="glass finance-filters"
              onSubmit={(event) => {
                event.preventDefault();
                const data = new FormData(event.currentTarget);
                const params = new URLSearchParams();
                for (const [key, value] of data)
                  if (value) params.set(key, String(value));
                setFilters(params.size ? "&" + params : "");
                setPage(1);
              }}
            >
              <label>
                Search
                <input className="field" type="search" name="q" maxLength={150} />
              </label>
              <label>
                Category
                <select className="field" name="categoryId">
                  <option value="">All categories</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name} · {category.type.toLowerCase()}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                From
                <input className="field" name="from" type="date" />
              </label>
              <label>
                To
                <input className="field" name="to" type="date" />
              </label>
              <button className="action">Apply</button>
              <button
                type="reset"
                onClick={() => {
                  setFilters("");
                  setPage(1);
                }}
              >
                Clear
              </button>
            </form>
          )}
          {loading ? (
            <p role="status">Loading finances…</p>
          ) : section === "overview" ? (
            <div className="finance-grid">
              {totals.map((row) => (
                <article className="glass" key={row.currency}>
                  <h2>{row.currency}</h2>
                  <dl className="finance-summary">
                    <dt>Monthly income</dt>
                    <dd>{money(row.income, row.currency)}</dd>
                    <dt>Monthly spending</dt>
                    <dd>{money(row.expenses, row.currency)}</dd>
                    <dt>Available balance · all time</dt>
                    <dd>{money(row.balance, row.currency)}</dd>
                  </dl>
                </article>
              ))}
              {progress.budgets.length > 0 && (
                <article className="glass">
                  <h2>Budget progress</h2>
                  {progress.budgets.map((row) => (
                    <p key={row.id}>
                      {row.category?.name} · {money(row.spent, row.currency)} of{" "}
                      {money(row.limit, row.currency)}{" "}
                      {row.warning && (
                        <strong className="finance-warning">
                          {" "}
                          ·{" "}
                          {row.warning === "APPROACHING"
                            ? "Approaching limit"
                            : "Limit reached"}
                        </strong>
                      )}
                    </p>
                  ))}
                </article>
              )}
              {progress.savings.length > 0 && (
                <article className="glass">
                  <h2>Savings progress</h2>
                  {progress.savings.map((row) => (
                    <p key={row.id}>
                      {row.name} · {money(row.saved, row.currency)} of{" "}
                      {money(row.target, row.currency)}
                    </p>
                  ))}
                </article>
              )}
              {!totals.length && !error && (
                <p>Add a transaction to see income, spending, and balance.</p>
              )}
            </div>
          ) : (
            <>
              <div className="finance-grid">
                {records.map((item) => (
                  <article className="glass finance-record" key={item.id}>
                    <h2>{item.name ?? item.description ?? item.category?.name}</h2>
                    {section === "transactions" && (
                      <>
                        <p>
                          {money(item.amount, item.currency)} ·{" "}
                          {item.type === "INCOME" ? "Income" : "Expense"}
                        </p>
                        <small>
                          {date(item.transactionDate)} · {item.category?.name}
                        </small>
                      </>
                    )}
                    {section === "budgets" && (
                      <>
                        <p>
                          {money(item.spent, item.currency)} spent of{" "}
                          {money(item.limit, item.currency)}
                        </p>
                        <p>{money(item.remaining, item.currency)} remaining</p>
                        {item.warning && (
                          <strong className="finance-warning">
                            {item.warning === "APPROACHING"
                              ? "Approaching limit"
                              : "Limit reached"}
                          </strong>
                        )}
                      </>
                    )}
                    {section === "savings" && (
                      <>
                        <p>
                          {money(item.saved, item.currency)} saved of{" "}
                          {money(item.target, item.currency)}
                        </p>
                        {item.deadline && <small>Deadline {date(item.deadline)}</small>}
                        <button
                          className="action"
                          disabled={busy}
                          onClick={() => {
                            setError("");
                            setDraft({ kind: "contributions", item });
                          }}
                        >
                          Add contribution
                        </button>
                        <details>
                          <summary>Contribution history</summary>
                          {item.contributions?.length ? (
                            <ul>
                              {item.contributions.map((row) => (
                                <li key={row.id}>
                                  {date(row.contributionDate)} ·{" "}
                                  {money(row.amount, item.currency)}
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p>No contributions yet.</p>
                          )}
                        </details>
                      </>
                    )}
                    {section === "subscriptions" && (
                      <>
                        <p>
                          {money(item.amount, item.currency)} ·{" "}
                          {item.frequency?.toLowerCase()}
                        </p>
                        <small>
                          {item.active ? "Active" : "Inactive"} · {item.category?.name}
                        </small>
                        <p>Next bill {date(item.nextBillingDate)}</p>
                        {item.active && (
                          <button
                            disabled={busy}
                            className="action"
                            onClick={() =>
                              void mutate(
                                "subscriptions/" + item.id + "/advance",
                                "POST",
                                { expected: date(item.nextBillingDate) },
                              )
                            }
                          >
                            Advance billing date
                          </button>
                        )}
                      </>
                    )}
                    {actions(item, section)}
                  </article>
                ))}
              </div>
              {!records.length && !error && (
                <p>No matching {sections[section].toLowerCase()}.</p>
              )}
              {section === "transactions" && (
                <div className="finance-row finance-pagination">
                  <button disabled={page <= 1} onClick={() => setPage((n) => n - 1)}>
                    Previous
                  </button>
                  <span>Page {page}</span>
                  <button disabled={!more} onClick={() => setPage((n) => n + 1)}>
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </main>
      {draft && (
        <Editor
          key={draft.kind + draft.item?.id}
          draft={draft}
          categories={categories}
          today={today}
          month={month}
          busy={busy}
          error={error}
          close={() => {
            setDraft(undefined);
            setError("");
          }}
          save={save}
        />
      )}
    </div>
  );
}
