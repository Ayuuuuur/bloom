"use client";
import { useEffect, useRef, useState } from "react";
export type Category = { id: string; name: string; type: "INCOME" | "EXPENSE" };
export type RecordItem = {
  id: string;
  name?: string;
  type?: Category["type"];
  amount?: string;
  currency?: string;
  categoryId?: string;
  category?: Category;
  description?: string;
  transactionDate?: string;
  month?: string;
  limit?: string;
  spent?: string;
  remaining?: string;
  warning?: string | null;
  target?: string;
  deadline?: string | null;
  saved?: string;
  contributions?: { id: string; amount: string; contributionDate: string }[];
  active?: boolean;
  frequency?: string;
  nextBillingDate?: string;
};
export type Mode =
  | "transactions"
  | "budgets"
  | "savings"
  | "subscriptions"
  | "categories"
  | "contributions";
export type Draft = { kind: Mode; item?: RecordItem };
export const labels = {
  transactions: "transaction",
  budgets: "budget",
  savings: "savings goal",
  subscriptions: "subscription",
  categories: "category",
  contributions: "contribution",
} as const;
export function Editor({
  draft,
  categories,
  today,
  month,
  busy,
  error,
  close,
  save,
}: {
  draft: Draft;
  categories: Category[];
  today: string;
  month: string;
  busy: boolean;
  error: string;
  close: () => void;
  save: (payload: object) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  const { kind, item } = draft;
  const [type, setType] = useState<Category["type"]>(item?.type ?? "EXPENSE");
  const isSavings = kind === "savings";
  const hasCategory =
    kind === "transactions" || kind === "budgets" || kind === "subscriptions";
  const showCurrency =
    kind !== "categories" && kind !== "contributions" && !(isSavings && item);
  const amountKey = kind === "budgets" ? "limit" : isSavings ? "target" : "amount";
  const amountLabel =
    kind === "budgets" ? "Spending limit" : isSavings ? "Target amount" : "Amount";
  function field(
    name: string,
    label: string,
    value?: string | null,
    fieldType = "text",
    required = true,
  ) {
    return (
      <label>
        {label}
        <input
          className="field"
          name={name}
          type={fieldType}
          required={required}
          defaultValue={value ?? ""}
          maxLength={name === "description" ? 500 : 100}
        />
      </label>
    );
  }
  return (
    <dialog
      ref={dialog}
      aria-labelledby="finance-editor-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <form
        className="finance-editor"
        onSubmit={(event) => {
          event.preventDefault();
          const body: Record<string, FormDataEntryValue | boolean | null> =
            Object.fromEntries(new FormData(event.currentTarget));
          if (kind === "subscriptions") body.active = body.active === "true";
          if (isSavings && !body.deadline) body.deadline = null;
          save(body);
        }}
      >
        <h2 id="finance-editor-title">
          {item && kind !== "contributions" ? "Edit" : "Add"} {labels[kind]}
        </h2>
        {error && <p role="alert">{error}</p>}
        {(kind === "categories" || isSavings || kind === "subscriptions") &&
          field("name", "Name", item?.name)}
        {(kind === "transactions" || kind === "categories") && (
          <label>
            Type
            <select
              className="field"
              name="type"
              value={type}
              onChange={(event) => setType(event.target.value as Category["type"])}
            >
              <option value="EXPENSE">Expense</option>
              <option value="INCOME">Income</option>
            </select>
          </label>
        )}
        {kind !== "categories" && (
          <label>
            {amountLabel}
            <input
              className="field"
              name={amountKey}
              inputMode="decimal"
              placeholder="0.00"
              defaultValue={kind === "contributions" ? "" : item?.[amountKey]}
              pattern="[0-9]{1,14}([.][0-9]{1,4})?"
              required
            />
          </label>
        )}
        {showCurrency && (
          <label>
            Currency code
            <input
              className="field"
              name="currency"
              pattern="[A-Z]{3}"
              placeholder="MAD"
              defaultValue={item?.currency}
              maxLength={3}
              required
            />
          </label>
        )}
        {hasCategory && (
          <label>
            Category
            <select
              className="field"
              name="categoryId"
              key={type}
              defaultValue={item?.categoryId ?? ""}
              required
            >
              <option value="" disabled>
                Choose a category
              </option>
              {categories
                .filter(
                  (category) =>
                    category.type === (kind === "transactions" ? type : "EXPENSE"),
                )
                .map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
            </select>
          </label>
        )}
        {kind === "transactions" && (
          <>
            {field("description", "Description", item?.description)}
            {field(
              "transactionDate",
              "Date",
              item?.transactionDate?.slice(0, 10) ?? today,
              "date",
            )}
          </>
        )}
        {kind === "budgets" &&
          field("month", "Month", item?.month?.slice(0, 7) ?? month, "month")}
        {isSavings &&
          field(
            "deadline",
            "Deadline (optional)",
            item?.deadline?.slice(0, 10),
            "date",
            false,
          )}
        {kind === "contributions" &&
          field("contributionDate", "Contribution date", today, "date")}
        {kind === "subscriptions" && (
          <>
            <label>
              Billing frequency
              <select
                className="field"
                name="frequency"
                defaultValue={item?.frequency ?? "MONTHLY"}
              >
                <option value="WEEKLY">Weekly</option>
                <option value="MONTHLY">Monthly</option>
                <option value="YEARLY">Yearly</option>
              </select>
            </label>
            {field(
              "nextBillingDate",
              "Next billing date",
              item?.nextBillingDate?.slice(0, 10) ?? today,
              "date",
            )}
            <label>
              Status
              <select
                className="field"
                name="active"
                defaultValue={item?.active === false ? "false" : "true"}
              >
                <option value="true">Active</option>
                <option value="false">Inactive</option>
              </select>
            </label>
          </>
        )}
        <div className="finance-row">
          <button type="button" disabled={busy} onClick={close}>
            Cancel
          </button>
          <button className="action" disabled={busy}>
            {busy ? "Saving…" : "Save " + labels[kind]}
          </button>
        </div>
      </form>
    </dialog>
  );
}
