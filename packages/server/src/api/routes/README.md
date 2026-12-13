# API Routes (`packages/server/src/api/routes`)

## Functional Overview

This directory defines the Express.js HTTP routing layer for the Visulate Property Management backend API (`/api/v1/*`). Each router module is implemented using a factory pattern (dependency injection of domain or AI services) to keep the HTTP transport layer decoupled from business logic and database access.

Across all routers in this directory, handlers are responsible for:
- Parsing and validating query parameters, route parameters, and JSON request payloads (throwing `ValidationError` from `../../errors` on invalid input).
- Delegating business workflows to domain services (`../../domains/*`) and AI services (`../../ai`).
- Formatting JSON HTTP responses and forwarding exceptions to centralized Express error-handling middleware via `next(err)`.

---

## Files & Component Responsibilities

| File | Factory / Exports | Delegated Services | Responsibilities & Key Endpoints |
| :--- | :--- | :--- | :--- |
| `accounting.router.ts` | `ServiceContainer`, `createLedgerRouter` (and related financial routers) | `AccountingService`, `BillingService`, `PaymentService`, `PayablesService` | Exposes financial and accounting API endpoints covering General Ledger operations (e.g., `POST /api/v1/ledger/journal-entries`, `GET /api/v1/ledger/trial-balance`) as well as billing/receivables, payments, and accounts payable workflows via the injected financial services. |
| `ai.router.ts` | `AiRouterDependencies`, `createAiRouter` | `DocumentIntakeService`, `PaymentMatcherService`, `TransactionCopilotService`, `YardiIngestionService` | Exposes AI-assisted property management endpoints, including OCR invoice/bill intake (`POST /api/v1/ai/ocr-intake` accepting text or base64 document buffers to draft AP bills) and routes backed by payment matching, transaction copilot, and Yardi ingestion services. |
| `contact.router.ts` | `createContactRouter` | `ContactService` | Manages the people and contact directory, supporting directory listings with optional `businessId` scoping and `search` filtering (`GET /api/v1/contacts/people`), person creation (`POST /api/v1/contacts/people`), and single-record lookup (`GET /api/v1/contacts/people/:id`). |
| `navigation.router.ts` | `createNavigationRouter` | `NavigationService` | Serves dynamic, role-based UI navigation metadata to the frontend, including available user roles (`GET /api/v1/navigation/roles`), L1/L2 navigation tabs filtered by role (`GET /api/v1/navigation/tabs`), and full role-tailored navigation trees (`GET /api/v1/navigation/tree`, defaulting to `MANAGER`). |
| `property.router.ts` | `createPropertyRouter` | `PropertyService` | Manages property portfolio resources, including paginated and geospatially bounded property queries (`GET /api/v1/properties` supporting `businessId`, `minLng`/`minLat`/`maxLng`/`maxLat`, `status`, `limit`, `offset`) and property creation (`POST /api/v1/properties`, which automatically provisions a default unit when `units == 1`). |
| `tenancy.router.ts` | `createTenancyRouter` | `TenancyService`, `ContactService` | Handles lease agreement and tenancy lifecycle endpoints, including listing active lease agreements by `businessId` (`GET /api/v1/tenancy/agreements/active`), retrieving agreements by ID (`GET /api/v1/tenancy/agreements/:id`), and creating active leases that transition units to `OCCUPIED` (`POST /api/v1/tenancy/agreements`). |

---

## Database Dependencies & Interactions

### Direct Database Dependencies
**None.** All six router files have zero direct database queries or table references in the codebase dependency index. Database access is strictly encapsulated in the downstream service layer.

### Transitive Database Dependencies (via Delegated Services)
Although the routers do not execute SQL directly, requests routed through this directory interact with the following indexed database objects through their injected services:

| Router File | Delegated Service(s) | Indexed Tables & Views Accessed Downstream |
| :--- | :--- | :--- |
| `accounting.router.ts` | `AccountingService`, `BillingService`, `PaymentService`, `PayablesService` | **Tables:** `PUBLIC.RNT_ACCOUNTS`, `PUBLIC.RNT_ACCOUNT_PERIODS`, `PUBLIC.RNT_LEDGER_ENTRIES`, `PUBLIC.RNT_PT_RULES`, `PUBLIC.RNT_PAYMENT_TYPES`, `PUBLIC.RNT_ACCOUNTS_RECEIVABLE`, `PUBLIC.RNT_ACCOUNTS_PAYABLE`, `PUBLIC.RNT_PAYMENTS`, `PUBLIC.RNT_PAYMENT_ALLOCATIONS`, `PUBLIC.RNT_SUPPLIERS_ALL`, `PUBLIC.RNT_PROPERTIES`, `PUBLIC.RNT_PROPERTY_UNITS`, `PUBLIC.RNT_TENANCY_AGREEMENT`, `PUBLIC.RNT_TENANT`, `PUBLIC.RNT_PEOPLE` |
| `ai.router.ts` | `TransactionCopilotService` *(and sibling AI services)* | **Tables:** `PUBLIC.RNT_PAYMENTS` |
| `contact.router.ts` | `ContactService` | **Tables:** `PUBLIC.RNT_PEOPLE`, `PUBLIC.RNT_PEOPLE_BU`, `PUBLIC.RNT_BUSINESS_UNITS`, `PUBLIC.RNT_PROPERTIES`, `PUBLIC.RNT_TENANT`<br>**Views:** `PUBLIC.V_BUSINESS_UNITS_HIERARCHY` |
| `navigation.router.ts` | `NavigationService` | **Tables:** `PUBLIC.RNT_MENUS`, `PUBLIC.RNT_MENU_TABS`, `PUBLIC.RNT_MENU_PAGES`, `PUBLIC.RNT_MENU_LINKS`, `PUBLIC.RNT_MENU_ROLES`, `PUBLIC.RNT_USER_ROLES` |
| `property.router.ts` | `PropertyService` | **Tables:** `PUBLIC.RNT_PROPERTIES`, `PUBLIC.RNT_PROPERTY_UNITS` |
| `tenancy.router.ts` | `TenancyService`, `ContactService` | **Tables:** `PUBLIC.RNT_TENANCY_AGREEMENT`, `PUBLIC.RNT_AGREEMENT_ACTIONS`, `PUBLIC.RNT_TENANT`, `PUBLIC.RNT_PROPERTIES`, `PUBLIC.RNT_PROPERTY_UNITS`, `PUBLIC.RNT_PEOPLE`, `PUBLIC.RNT_PEOPLE_BU`, `PUBLIC.RNT_BUSINESS_UNITS`<br>**Views:** `PUBLIC.V_ACTIVE_TENANCY_AGREEMENTS`, `PUBLIC.V_BUSINESS_UNITS_HIERARCHY` |

---

## Submodules / Subdirectories

This directory contains no subdirectories.

---

## Maintenance & Modernization Notes

- **Encapsulation Leak in `accounting.router.ts`**: The `POST /journal-entries` handler currently calls `accountingService.recordJournalEntry((accountingService as any).pool, req.body)`, reaching into a private/untyped `pool` property on `AccountingService`. Refactor `AccountingService` to manage its own connection pool or transaction client internally (e.g., an overload or default parameter) so routers never touch database pool handles directly.
- **Request Validation Standardization**: Query and body validation is currently performed imperatively inside each route handler (e.g., manual `parseFloat`/`parseInt` checks in `property.router.ts` and required-field checks throwing `ValidationError`). Introducing schema-based validation middleware (such as Zod or Joi) would prevent `NaN` edge cases from malformed query parameters and ensure consistent request typing across all endpoints.
- **Role & Authentication Hardening**: In `navigation.router.ts`, `/tree` defaults the `role` query parameter to `'MANAGER'` when omitted. As authentication and RBAC middleware mature, derive the active role and permitted `businessId` scope from the authenticated session/JWT rather than trusting client-supplied query parameters.
- **Payload Size & Async Handling for AI OCR**: `ai.router.ts` accepts base64-encoded document buffers inline in JSON bodies (`POST /ocr-intake`). Ensure Express body-size limits are tuned appropriately or consider migrating large document uploads to `multipart/form-data` / object storage with asynchronous processing.
- **Schema Coupling & Migration Safety**: Because all SQL resides in downstream services, database schema changes (such as updates to `RNT_*` tables or `V_*` views) should not require route signature changes unless response DTO shapes or query filter contracts change.
