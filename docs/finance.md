# Personal finance

Open Finance from Bloom’s sidebar after signing in. Add transactions, choose a period for the overview and budgets, or use the Savings goals and Subscriptions tabs. Transaction history supports search, category and date filters, and pagination.

## Calculations and data

- `Transaction` records income or expense in an explicit currency. `FinanceCategory` separates income and expense categories for each owner. The first category request initializes that account’s defaults.
- `Budget` has one limit per owner, expense category, currency, and calendar month. Only matching expenses count. A warning starts at 80% and changes at 100%. Budgets can go over their limits, with a negative remaining amount.
- `SavingsGoal` holds a target and optional deadline. `SavingsContribution` inherits the goal’s currency. Contributions and target edits lock the same goal row in a transaction to enforce the cap. Contributions track progress separately from income and expenses. Deleting a savings goal also deletes its contribution history.
- `Subscription` stores an amount, category, due date, recurrence, and active status. Advancing a date moves one billing period without recording an expense. Monthly and yearly dates use the original day or the last day of shorter months. Requests must carry the displayed due date to prevent accidental repeated advances.
- Money is stored as PostgreSQL `DECIMAL(18,4)`. APIs accept positive decimal strings with up to four decimal places. Aggregation uses PostgreSQL decimals and arithmetic uses Prisma Decimal. The overview shows income and spending for the selected month and all-time income minus expenses as available balance, grouped by currency. No exchange rates or calculated balances are stored.

The API resolves owners from the session. Queries include the owner, and composite foreign keys enforce same-owner category and savings links. No bank connections or automatic payments are implemented.

## API

All paths below are under `/api/finance`. Responses follow Bloom’s authenticated data/error conventions.

| Path                       | Methods                                                 |
| -------------------------- | ------------------------------------------------------- |
| /overview                  | GET with optional month                                 |
| /transactions              | GET with page, q, categoryId, from, to. POST to create. |
| /transactions/:id          | GET, PATCH, DELETE                                      |
| /categories                | GET and POST                                            |
| /budgets                   | GET with optional month. POST to create.                |
| /budgets/:id               | PATCH, DELETE                                           |
| /savings                   | GET with contribution history. POST to create.          |
| /savings/:id               | PATCH, DELETE                                           |
| /savings/:id/contributions | POST                                                    |
| /subscriptions             | GET and POST                                            |
| /subscriptions/:id         | PATCH, DELETE                                           |
| /subscriptions/:id/advance | POST with expected in YYYY-MM-DD format                 |

Dates use YYYY-MM-DD and months use YYYY-MM. The default month uses the account timezone.

## Test workflow

Apply migrations and run the app against an isolated test database. Use the integration commands in the README. The finance suite verifies currency separation, exact totals, monthly budgets, concurrent contribution limits, owner checks, and subscription recurrence. Run `node tests/billing.test.mjs` for calendar-date recurrence tests.
