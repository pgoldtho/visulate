# Accounting Domain (`packages/server/src/domains/accounting`)

## Functional Overview

The Accounting domain implements the server-side general ledger and double-entry bookkeeping engine for the property management application. It encapsulates the business logic for:

- **Double-Entry Journal Posting**: Recording debit and credit ledger entries driven by configurable posting rules or explicit account overrides, linked optionally to properties, accounts receivable (`arId`), accounts payable (`apId`), or payment allocations (`payAllocId`).
- **Posting Rule Resolution**: Mapping business units, payment types, and transaction types (`APS`, `APP`, `ARS`, `ARP`, `DEP`) to their corresponding debit and credit general ledger accounts.
- **Accounting Period Controls**: Validating that journal entries are posted into open accounting periods and rejecting writes to closed periods via domain-specific errors (`PeriodClosedError`).
- **Financial Reporting**: Aggregating ledger activity into structured reports such as Trial Balance reports categorized by account type (`ASSET`, `LIABILITY`, `EQUITY`, `REVENUE`, `EXPENSE`).

## Files & Component Responsibilities

| File | Size | Responsibilities |
| :--- | :--- | :--- |
| `accounting.service.ts` | ~11 KB | Core accounting domain service. Uses shared database query helpers (`IDatabasePool`, `QueryExecutor`, `queryMany`, `queryOne`, `queryOneOrNone` from `../../db`) and domain error types (`DomainError`, `PeriodClosedError`, `RuleNotFoundError` from `../../errors`). Defines key domain types including `TransactionType`, `JournalEntryInput`, `PostingRule`, `TrialBalanceAccount`, and `TrialBalanceReport`, and implements ledger posting, rule lookup, period validation, and trial balance reporting against the accounting tables. |

## Database Dependencies & Interactions

`accounting.service.ts` interacts with five core `PUBLIC` schema tables using parameterized SQL executed via the server's `IDatabasePool` / `QueryExecutor` database abstraction:

| Database Object | Type | Schema/Owner | Role & Interaction |
| :--- | :--- | :--- | :--- |
| `RNT_ACCOUNTS` | `TABLE` | `PUBLIC` | Chart of accounts definitions (account numbers, names, and account types such as `ASSET`, `LIABILITY`, `EQUITY`, `REVENUE`, and `EXPENSE`) used for posting validation and trial balance aggregation. |
| `RNT_ACCOUNT_PERIODS` | `TABLE` | `PUBLIC` | Tracks open and closed accounting periods per business unit. Checked prior to posting ledger entries to enforce period lock controls (`PeriodClosedError`). |
| `RNT_LEDGER_ENTRIES` | `TABLE` | `PUBLIC` | Stores double-entry general ledger transactions (debit/credit entries, entry dates, descriptions, amounts, and foreign references to properties, AR, AP, or payment allocations). Queried to compute trial balances. |
| `RNT_PAYMENT_TYPES` | `TABLE` | `PUBLIC` | Reference catalog of payment/charge types shared across accounting and billing (`billing.service.ts`), joined with posting rules to classify ledger transactions. |
| `RNT_PT_RULES` | `TABLE` | `PUBLIC` | Defines business-unit-specific double-entry posting rules mapping a `(business_id, payment_type_id, transaction_type)` tuple to `debit_account` and `credit_account` IDs. Missing rules trigger `RuleNotFoundError`. |

### Related Database Views
While not directly indexed in `accounting.service.ts`, the underlying tables also back reporting views defined in `packages/database/migrations/002_views.sql` (`V_ACCOUNT_PERIOD_BALANCES` and `V_LEDGER_TRANSACTIONS`). Schema changes to these tables should be coordinated with those views.

## Submodules / Subdirectories

None. This directory currently contains no subdirectories.

## Maintenance & Modernization Notes

- **Legacy Parity**: This TypeScript service modernizes general ledger logic historically spread across Oracle PL/SQL packages (`code/database/plsql/rnt_ledger_pkg.sql`, `rnt_ledger_entries_pkg.sql`, `rnt_accounts_pkg.sql`, `rnt_account_periods_pkg.sql`, `rnt_pt_rules_pkg.sql`) and legacy PHP database classes (`code/php/classes/database/rnt_ledger.class.php`, `rnt_journal.class.php`, `rnt_payment_rules.class.php`, `rnt_reports.class.php`). Reference `docs/projects/property-management/02-designs/work-packages/wp-04-accounting-ledger-engine.md` and `docs/projects/property-management/02-designs/02-application-services-tdd.md` when modifying accounting rules.
- **Transactional Atomicity**: Because upstream domain services (billing, payables, and payments) generate ledger entries alongside operational records (`RNT_ACCOUNTS_RECEIVABLE`, `RNT_ACCOUNTS_PAYABLE`, `RNT_PAYMENT_ALLOCATIONS`), ensure callers pass a transactional `QueryExecutor` so operational and general ledger writes commit or roll back atomically.
- **Identifier & Numeric Precision**: Domain interfaces accept `bigint | number | string` for database identifiers to safely handle `BIGINT` values serialized as strings by database drivers. Take care with floating-point arithmetic when aggregating `totalDebit`, `totalCredit`, and `netBalance` in Trial Balance calculations.
- **Domain Error Contracts**: Callers rely on re-exported error classes (`DomainError`, `PeriodClosedError`, `RuleNotFoundError`) to distinguish business rule violations (closed period or missing posting rule) from unexpected database failures.
