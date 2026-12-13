# Web Server API Routes (`packages/web/server/api`)

## Functional Overview
This directory defines the Backend-for-Frontend (BFF) API layer for the Nuxt/Nitro web application (`packages/web`). Using Nuxt/Nitro file-based routing, each subdirectory maps directly to an `/api/*` HTTP route namespace consumed by the web frontend.

The BFF routes act as an intermediary between Vue/Nuxt frontend clients and the backend REST services (`packages/server`), handling:
- **Request proxying & aggregation**: Forwarding requests to domain services (business units, properties, billing, general ledger, navigation, and AI copilot) and aggregating metrics for views such as the portfolio dashboard.
- **Payload normalization**: Transforming backend responses into frontend-friendly DTOs (e.g., `BusinessUnitDto`, normalized property/unit/GeoJSON structures, and trial balance payloads).
- **Incremental feature enablement**: Serving in-memory or mock stub endpoints for workflows not yet wired to live backend endpoints (such as payment allocation, rent roll generation, AP bill creation, and AI document intake).

## Files & Component Responsibilities
There are no source files directly in the root of `packages/web/server/api`. All Nitro event handlers are organized within domain-specific and versioned subdirectories listed below.

## Database Dependencies & Interactions
- **Direct Database Dependencies:** None. No files in `packages/web/server/api` (or its child route namespaces) execute SQL queries or connect directly to the database.
- **Indirect Backend Interactions:** Live BFF routes communicate over HTTP with `packages/server`, which owns all database access against the underlying property management schema (including business units, properties/units, accounts receivable/payable, general ledger, payments, and role-based navigation tables/views).

## Submodules / Subdirectories

| Subdirectory | Route Namespace | Implementation Status | Responsibilities |
| :--- | :--- | :--- | :--- |
| [`ai/`](./ai/README.md) | `/api/ai/*` | Mixed (Proxy + Mock) | Organizes AI-assisted BFF routes, grouping the `transaction-copilot` backend proxy endpoint and a mock `document-intake` OCR upload endpoint. |
| [`billing/`](./billing/README.md) | `/api/billing/*` | Mixed (Proxy + Stubs) | Proxies live Accounts Receivable (AR) rent roll and aging queries to the backend server while currently serving stubbed endpoints for rent roll generation and Accounts Payable (AP) bill creation. |
| [`business-units/`](./business-units/README.md) | `/api/business-units` | Live Proxy | Provides `GET /api/business-units`, proxying business unit data from the backend contacts service and transforming it into typed `BusinessUnitDto` objects for the frontend. |
| [`dashboard/`](./dashboard/README.md) | `/api/dashboard/*` | Live Proxy / Aggregator | Provides `GET /api/dashboard/stats`, aggregating portfolio property, occupancy, rent, and AR aging metrics for a selected business unit from the backend REST API. |
| [`ledger/`](./ledger/README.md) | `/api/ledger/*` | Live Proxy | Provides general ledger reporting endpoints, proxying and normalizing trial balance requests from the web client to the backend accounting service. |
| [`payments/`](./payments/README.md) | `/api/payments/*` | Stub | Provides `POST /api/payments/allocate` for the web frontend, currently implemented as an in-memory stub. |
| [`properties/`](./properties/README.md) | `/api/properties/*` | Live Proxy | Implements `GET /api/properties` and `GET /api/properties/:id`, proxying requests to the backend property service and normalizing property, GeoJSON coordinate, occupancy, and unit payloads. |
| [`v1/`](./v1/README.md) | `/api/v1/*` | Live Proxy (Versioned Namespace) | Provides the `v1` versioned BFF API namespace, currently organizing role-based navigation proxy endpoints under `v1/navigation/`. |

## Maintenance & Modernization Notes
- **Replacing Stubbed Endpoints:** Several routes (`payments/allocate`, `billing` rent roll generation and AP bill creation, and `ai/document-intake`) are currently stubbed or mocked. When connecting them to `packages/server`, ensure request/response contracts remain compatible with frontend consumers and add proper error-propagation handling.
- **API Versioning Consistency:** Most domain routes currently reside directly under `/api/*`, whereas navigation endpoints live under `/api/v1/*`. Establish and document a consistent versioning convention as additional backend domains are exposed or evolved.
- **Maintain BFF Boundary:** Keep database queries and domain business logic inside `packages/server`. Limit handlers under `packages/web/server/api` to authentication/session forwarding, upstream aggregation, response normalization, and frontend-oriented DTO shaping.
- **Shared Contracts:** When backend schemas or service DTOs change (for example, property GeoJSON fields, `BusinessUnitDto`, or trial balance structures), update the corresponding normalization logic in the relevant subdirectory to prevent silent frontend regressions.
