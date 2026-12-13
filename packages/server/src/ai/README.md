# AI Services (`packages/server/src/ai`)

## Functional Overview

The `packages/server/src/ai` module implements intelligent automation, entity resolution, and data-ingestion services for the Visulate Property Management server. Rather than directly executing database queries, these services operate primarily on in-memory lookup contexts (`PropertyLookup`, `TenantLookup`, `SupplierLookup`) defined in `../types/ai.types` to parse unstructured or semi-structured inputs—such as vendor bills, bank/Zelle/check payment notifications, natural-language user prompts, and Yardi CSV exports—into structured, reviewable domain drafts and confirmation payloads.

A shared fuzzy string-matching utility (`calculateSimilarity`) underpins entity matching across all four services in this directory.

---

## Files & Component Responsibilities

| File | Primary Exports | Responsibilities |
| :--- | :--- | :--- |
| `index.ts` | Barrel re-exports | Re-exports shared AI type definitions from `../types/ai.types` alongside all four service modules in this directory. |
| `document_intake.service.ts` | `DocumentIntakeService`, `calculateSimilarity` | Parses incoming bills/documents (`ParsedBillData`, `BillLineItem`) and resolves them against configured `SupplierLookup` and `PropertyLookup` lists to produce `DraftAccountsPayable` proposals. Also exports `calculateSimilarity`, a token Jaccard + substring-containment fuzzy matcher shared by the other AI services. |
| `payment_matcher.service.ts` | `PaymentMatcherService` | Matches raw bank, Zelle, or check payment notifications (`PaymentNotificationInput`) to active tenants (`TenantLookup`) and expected rent amounts via `matchPayment()`, extracting monetary amounts, normalizing dates, and resolving sender/tenant candidates into a `PaymentMatchResult`. |
| `transaction_copilot.service.ts` | `TransactionCopilotService` | Conversational transaction resolution engine (`parsePrompt()`). Performs intent detection, entity resolution (properties, tenants, suppliers), relative/temporal date parsing, and validation on natural-language prompts (e.g., `"Daryl Terrace paid their rent on the 23rd"`) to generate a structured `CopilotConfirmationCard`. |
| `yardi_ingestion.service.ts` | `YardiIngestionService` | Parses CSV exports from Yardi Rent Roll / Tenant Ledger via `parseYardiCsv()` to support 2026–2027 interim backfill. Resolves rows (`YardiRow`) against properties and tenants and produces `YardiIngestionSummary` and `YardiIngestionRecord[]` mapped to business unit, AR payment type (default `1` = Rent), and default ledger accounts (e.g., `1010` = Operating Cash). |

---

## Database Dependencies & Interactions

The services in this directory are designed as stateless/context-injected processing engines rather than direct data-access repositories. Only one database object is indexed as referenced in this directory:

| Database Object | Schema / Type | Referenced By | Interaction & Domain Context |
| :--- | :--- | :--- | :--- |
| `RNT_PAYMENTS` | `PUBLIC` (`TABLE`) | `transaction_copilot.service.ts` | Referenced in transaction resolution/confirmation workflows aligned with the core payments table (`RNT_PAYMENTS`), which is managed across `packages/server/src/domains/payments/payment.service.ts`, `packages/database/migrations/001_initial_schema.sql`, legacy PL/SQL (`rnt_payments_pkg.sql`, `rnt_ledger_pkg.sql`), and ETL tooling (`tools/migration/etl_pipeline.py`). |

### Indirect Domain Alignment
Although `document_intake.service.ts`, `payment_matcher.service.ts`, and `yardi_ingestion.service.ts` have no direct indexed SQL dependencies, their outputs and lookup contexts map closely to core schema entities managed by `packages/server/src/domains/*`:
- **Accounts Payable (`RNT_ACCOUNTS_PAYABLE`, `RNT_SUPPLIERS_ALL`, `RNT_PROPERTIES`)**: Target domain for `DocumentIntakeService` drafts.
- **Payments & Receivables (`RNT_PAYMENTS`, `RNT_ACCOUNTS_RECEIVABLE`, `RNT_TENANT`, `RNT_TENANCY_AGREEMENT`)**: Target domain for `PaymentMatcherService` and `TransactionCopilotService`.
- **Accounting & Ledger (`RNT_ACCOUNTS`, `RNT_PAYMENT_TYPES`, `RNT_LEDGER_ENTRIES`)**: Default account codes and payment type IDs configured during `YardiIngestionService` backfill parsing.

---

## Submodules / Subdirectories

None. This directory is a leaf module containing no subdirectories.

---

## Maintenance & Modernization Notes

- **Shared Matching Utility Coupling**: `payment_matcher.service.ts`, `transaction_copilot.service.ts`, and `yardi_ingestion.service.ts` all import `calculateSimilarity` from `document_intake.service.ts`. If fuzzy matching logic grows (e.g., adding Levenshtein distance, phonetic matching, or embedding-based semantic search), extract it into a dedicated shared utility module to decouple the services from `document_intake.service.ts`.
- **Context Synchronization**: All services rely on caller-supplied lookup arrays (`setTenants`, `setContext`, `setEntities`, or constructor injection). Ensure callers refresh lookup contexts from the authoritative domain services so stale tenant, property, or supplier records do not cause false matches.
- **Hardcoded Accounting Defaults in Yardi Ingestion**: `YardiIngestionService.parseYardiCsv` defaults `businessId` to `1`, `arPaymentTypeId` to `1` (Rent), and `defaultDebitAccount` to `1010` (Operating Cash). When onboarding new business units or modifying chart-of-accounts seed data (`RNT_ACCOUNTS`, `RNT_PAYMENT_TYPES`), pass explicit options rather than relying on defaults.
- **Schema Consistency for Copilot Outputs**: Changes to `RNT_PAYMENTS` columns or payment-posting rules in `packages/server/src/domains/payments/payment.service.ts` should be reflected in `transaction_copilot.service.ts` and `../types/ai.types` so confirmation cards remain valid for downstream persistence.
- **Heuristic vs. LLM Evolution**: Current parsing relies heavily on deterministic regex extraction (currency amounts, dates, Zelle sender patterns) and token Jaccard similarity. Preserve deterministic unit tests and confidence/validation checks (`validationErrors`) if integrating external LLM or OCR providers.
