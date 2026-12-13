# Server Type Definitions (`packages/server/src/types`)

## Functional Overview

The `packages/server/src/types` directory centralizes shared TypeScript interfaces and type definitions used across the backend server (`packages/server`). Currently, it provides the data contracts for AI-assisted workflows—including invoice/bill intake parsing, draft accounts payable generation, supplier matching, payment matching, and transaction copilot operations—adhering to SOW Section 3.4, TDD Section 5, and the WP-05 specification.

By isolating these contracts from service implementations, this directory ensures type safety across AI extraction pipelines, validation logic, and downstream domain services.

---

## Files & Component Responsibilities

| File | Size | Responsibility |
| --- | --- | --- |
| `ai.types.ts` | ~4.3 KB | Defines TypeScript interfaces for AI Intake, Payment Matching, and Copilot features. Core types include: <br>• `BillLineItem`: Individual line item description and amount on an extracted invoice.<br>• `ParsedBillData`: Structured output produced from raw bill/invoice parsing (supplier name, invoice/due dates, total amount, property address, and line items).<br>• `DraftAccountsPayable`: Candidate accounts payable record enriched with matched supplier/property IDs, confidence scores, validation status (`'VALID' \| 'WARNING' \| 'NEEDS_REVIEW'`), and warning messages.<br>• `SupplierLookup`: Reference data contract for matching parsed supplier details against existing supplier records (`supplierId`, `name`, `taxId`, `phone`, `email`).<br>• Additional AI payment matching and copilot data structures defined in the remainder of the module. |

---

## Database Dependencies & Interactions

**Direct Database Dependencies:** None.

Files in `packages/server/src/types` are pure TypeScript type definitions and do not directly execute queries or import database clients.

**Indirect Domain Alignment:**
Although this directory has no indexed database dependencies, its interfaces model entities and primary key references consumed by AI and domain services (such as `packages/server/src/ai/transaction_copilot.service.ts` and `packages/server/src/domains/payables/payable.service.ts`), which interact with underlying relational tables including:
- `RNT_ACCOUNTS_PAYABLE` (mapped via `DraftAccountsPayable`)
- `RNT_SUPPLIERS_ALL` (mapped via `SupplierLookup` and `supplierId`)
- `RNT_PROPERTIES` (referenced via `propertyId` and `propertyAddress`)
- `RNT_PAYMENTS` (associated with AI payment matching and copilot workflows)

---

## Submodules / Subdirectories

There are no subdirectories in `packages/server/src/types`.

---

## Maintenance & Modernization Notes

- **Numeric / `bigint` Compatibility:** Identifier fields such as `supplierId` and `propertyId` are typed as `number | bigint` to accommodate PostgreSQL/Oracle integer and `BIGINT` key representations returned by database drivers. Ensure JSON serialization layers handle `bigint` safely when exposing these DTOs over HTTP APIs.
- **Schema Synchronization:** Because these interfaces are decoupled from database migrations (`packages/database/migrations`), any schema changes to `RNT_ACCOUNTS_PAYABLE`, `RNT_SUPPLIERS_ALL`, `RNT_PROPERTIES`, or `RNT_PAYMENTS` should be audited against `ai.types.ts` to prevent silent drift.
- **Runtime Validation:** TypeScript interfaces are erased at compile time. When parsing untrusted LLM/AI extraction outputs into `ParsedBillData` or `DraftAccountsPayable`, pair these types with runtime schema validation (e.g., Zod or JSON Schema validators) in the consuming AI services.
- **Future Expansion:** As additional server-side modules adopt shared domain or API contracts, organize new type files by functional domain (e.g., `accounting.types.ts`, `tenancy.types.ts`) and consider adding a barrel `index.ts` export if cross-module imports grow.
