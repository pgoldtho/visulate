# Web Components (`packages/web/components`)

## Functional Overview

The `packages/web/components` directory serves as the root component library for the `packages/web` Nuxt / Vue 3 frontend application. Rather than placing component files directly at this level, it organizes reusable Vue 3 components into dedicated subdirectories by responsibility: shared, low-level UI primitives (`ui/`) and AI-assisted workflow components (`ai/`).

## Files & Component Responsibilities

There are currently no source files directly in `packages/web/components`. All component implementations reside in the subdirectories documented below.

| Path | Type | Responsibility |
| :--- | :--- | :--- |
| `ai/` | Subdirectory | AI-powered interactive workflow components for invoice OCR intake and natural-language transaction entry. |
| `ui/` | Subdirectory | Shared, Tailwind-styled Vue 3 presentational UI primitive library. |

## Database Dependencies & Interactions

This directory has **no direct database dependencies**.

- **`ui/` components** are purely presentational and have no awareness of backend APIs or database schemas.
- **`ai/` components** do not access the database directly; instead, they delegate document processing, natural-language parsing, and persistence to backend API endpoints and Pinia stores. Downstream backend services (for example, `packages/server/src/ai/transaction_copilot.service.ts`, which interacts with `PUBLIC.RNT_PAYMENTS`, and payable/invoice services) handle all database queries and schema interactions.

## Submodules / Subdirectories

- **[`ai/`](./ai/README.md)**: Provides Vue 3 AI-powered UI components for drag-and-drop invoice OCR intake (`BillIntakeDropzone.vue`) and natural-language transaction entry (`TransactionCopilotModal.vue`), delegating processing and database persistence to backend API endpoints and Pinia stores.
- **[`ui/`](./ui/README.md)**: Organizes the shared, Tailwind-styled Vue 3 UI primitive library (`badge`, `button`, `card`, `dialog`, `input`, and `table`) for the `packages/web` Nuxt frontend, providing reusable presentational building blocks with no direct database dependencies.

## Maintenance & Modernization Notes

- **Separation of Concerns**: Keep `ui/` strictly focused on stateless or purely visual primitives with no API or Pinia store coupling. Feature-specific or backend-integrated components (such as those in `ai/`) should compose `ui/` primitives while delegating data fetching and mutations to Pinia stores or server endpoints.
- **Nuxt Auto-Import Conventions**: When adding new subdirectories or components under `packages/web/components`, follow the Nuxt component directory naming conventions so auto-imported component names remain predictable and collision-free.
- **API Contract Alignment**: Because components in `ai/` rely on backend endpoints for OCR extraction and transaction creation, any schema changes in `packages/database` or API response changes in `packages/server` should be coordinated with the corresponding request/response TypeScript types and Pinia store actions rather than embedding data-layer assumptions directly into Vue templates.
