# AI Server API Routes (`packages/web/server/api/ai`)

## Functional Overview

This directory defines the Nuxt/Nitro Backend-for-Frontend (BFF) route namespace for AI-assisted workflows under `/api/ai/*` in the web application (`packages/web`). Using Nitro's file-based routing conventions, it groups server-side API endpoints that bridge the web frontend with backend AI services—such as natural-language transaction parsing and document OCR intake—handling request validation, proxying, and response normalization before returning data to Vue components.

## Files & Component Responsibilities

This directory contains no direct source files; it acts exclusively as a routing namespace organizing feature-specific AI API subdirectories.

| File / Entry | Type | Responsibility |
| --- | --- | --- |
| `document-intake/` | Subdirectory | Houses the `/api/ai/document-intake/*` Nitro server route(s) for invoice/receipt OCR intake. |
| `transaction-copilot/` | Subdirectory | Houses the `/api/ai/transaction-copilot/*` Nitro server route(s) for natural-language transaction parsing. |

## Database Dependencies & Interactions

- **Direct Database Dependencies:** None. As part of the Nuxt/Nitro BFF layer, endpoints under `packages/web/server/api/ai` do not query the database directly and have no indexed database objects in this directory.
- **Indirect / Downstream Interactions:**
  - `transaction-copilot` proxies validated requests to the backend AI Transaction Copilot service (`packages/server/src/ai/transaction_copilot.service.ts`), which interacts with `PUBLIC.RNT_PAYMENTS` and related backend domain services.
  - `document-intake` is currently implemented as a standalone mock handler and performs no database or backend persistence operations.

## Submodules / Subdirectories

- **[`document-intake`](./document-intake/README.md)**: Provides the Nuxt/Nitro `POST /api/ai/document-intake/ocr` server endpoint, currently implemented as a mock handler that accepts multipart invoice/receipt uploads and returns simulated OCR-extracted billing metadata with no direct database dependencies.
- **[`transaction-copilot`](./transaction-copilot/README.md)**: Provides the Nuxt/Nitro BFF `POST` endpoint that validates natural-language transaction prompts, proxies them to the backend AI Transaction Copilot service, and normalizes the parsed payment card payload for the web frontend.

## Maintenance & Modernization Notes

- **Mock-to-Production Migration (`document-intake`)**: When replacing the simulated OCR handler in `document-intake` with a real backend/AI service integration, mirror the BFF proxy, input validation, and payload normalization patterns established in `transaction-copilot`.
- **Contract Alignment**: Because these endpoints normalize backend AI responses for frontend consumption, schema changes in `packages/server/src/ai/*` should be coordinated with the corresponding BFF handlers here to prevent breaking UI payload expectations.
- **Keep Database Access Decoupled**: Maintain strict separation of concerns by keeping all SQL/database access inside `packages/server` domain services rather than introducing direct database queries into Nitro BFF routes.
- **Cross-Cutting Concerns**: As additional `/api/ai/*` capabilities are added, consider standardizing authentication forwarding, multipart/file size limits, request timeouts, and structured error handling across all AI BFF routes.
