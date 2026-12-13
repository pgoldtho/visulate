# API Layer (`packages/server/src/api`)

## Functional Overview

The `packages/server/src/api` directory serves as the HTTP transport and REST API layer for the Visulate Property Management server (`packages/server`). It provides the structural namespace for versioned Express.js API routing (`routes/`), separating HTTP request handling, routing, and input validation from core business logic and persistence concerns.

In the server's layered architecture, this module acts purely as an entry boundary: incoming HTTP requests are routed and validated here, then delegated via dependency injection to downstream domain services (`packages/server/src/domains/*`) and AI workflow services (`packages/server/src/ai/*`).

## Files & Component Responsibilities

This directory currently contains no direct source files; all API routing components are organized within its `routes/` subdirectory.

| File / Entry | Type | Responsibility |
| --- | --- | --- |
| `routes/` | Directory | Contains the dependency-injected Express.js v1 REST API routers for all exposed application domains and AI workflows. |

## Database Dependencies & Interactions

**Direct Database Dependencies:** None.

Files under `packages/server/src/api` do not query the database directly and have no direct references to database tables, views, or stored functions. By architectural design, all database interactions (against `RNT_*` tables and `V_*` views in the `property_mgmt` schema) are encapsulated in downstream service modules, including:

- **Accounting & Ledger:** `packages/server/src/domains/accounting/accounting.service.ts` (`RNT_ACCOUNTS`, `RNT_ACCOUNT_PERIODS`, `RNT_LEDGER_ENTRIES`, `RNT_PAYMENT_TYPES`, `RNT_PT_RULES`)
- **Billing, Payables & Payments:** `packages/server/src/domains/billing/billing.service.ts`, `packages/server/src/domains/payables/payable.service.ts`, and `packages/server/src/domains/payments/payment.service.ts` (`RNT_ACCOUNTS_RECEIVABLE`, `RNT_ACCOUNTS_PAYABLE`, `RNT_PAYMENTS`, `RNT_PAYMENT_ALLOCATIONS`, `RNT_SUPPLIERS_ALL`)
- **Contacts & Business Units:** `packages/server/src/domains/contacts/contact.service.ts` (`RNT_PEOPLE`, `RNT_PEOPLE_BU`, `RNT_BUSINESS_UNITS`, `V_BUSINESS_UNITS_HIERARCHY`)
- **Navigation:** `packages/server/src/domains/navigation/navigation.service.ts` (`RNT_MENUS`, `RNT_MENU_TABS`, `RNT_MENU_PAGES`, `RNT_MENU_LINKS`, `RNT_MENU_ROLES`, `RNT_USER_ROLES`)
- **Properties & Tenancy:** `packages/server/src/domains/properties/property.service.ts` and `packages/server/src/domains/tenancy/tenancy.service.ts` (`RNT_PROPERTIES`, `RNT_PROPERTY_UNITS`, `RNT_TENANT`, `RNT_TENANCY_AGREEMENT`, `RNT_AGREEMENT_ACTIONS`, `V_ACTIVE_TENANCY_AGREEMENTS`)
- **AI Workflows:** `packages/server/src/ai/transaction_copilot.service.ts` (`RNT_PAYMENTS`)

## Submodules / Subdirectories

### [`routes/`](./routes/README.md)
This directory implements the dependency-injected Express.js v1 REST API routers for accounting, AI workflows, contacts, navigation, properties, and tenancy, validating HTTP inputs and delegating all business logic and database operations to downstream services.

## Maintenance & Modernization Notes

- **Preserve Layer Separation:** Keep this directory strictly limited to HTTP concerns (routing, middleware, request validation, and response serialization). Do not introduce SQL queries, database client imports, or domain business rules into the API layer.
- **Dependency Injection:** Continue passing domain and AI service instances into router factories so route handlers remain straightforward to unit-test without requiring a live database connection.
- **API Versioning & Middleware:** As the API evolves (for example, introducing shared authentication/authorization middleware, standardized error-handling middleware, OpenAPI documentation, or `v2` endpoints), `packages/server/src/api` is the appropriate parent directory for shared HTTP-layer modules alongside `routes/`.
- **Legacy Parity:** Because this API modernizes legacy PHP and Oracle PL/SQL (`rnt_*_pkg`) workflows, changes to request/response contracts here should be coordinated with both the frontend (`packages/web`) and the corresponding downstream domain services.
