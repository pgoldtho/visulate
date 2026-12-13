# AI Document Intake API (`packages/web/server/api/ai/document-intake`)

## Functional Overview

This directory contains Nuxt/Nitro (`h3`) server API endpoints for AI-assisted document intake within the web application (`packages/web`). Specifically, it exposes the `POST /api/ai/document-intake/ocr` endpoint designed to accept uploaded invoices or receipts via multipart form data and return structured billing metadata (such as supplier details, invoice dates, amounts, and matched entity IDs) to streamline accounts payable entry.

Currently, the endpoint provides a simulated/mock OCR response to support frontend development and workflow prototyping without requiring a live vision/OCR model backend.

## Files & Component Responsibilities

| File | Route / Export | Responsibility |
| :--- | :--- | :--- |
| `ocr.post.ts` | `POST /api/ai/document-intake/ocr` (`default` `h3` event handler) | Parses incoming `multipart/form-data` using `readMultipartFormData(event)`, extracts the uploaded file's name (defaulting to `invoice.pdf`), and returns a simulated OCR JSON payload containing `supplierName`, `invoiceNumber`, `invoiceDate`, `dueDate`, `totalAmount`, `propertyAddress`, `matchedSupplierId`, `matchedPropertyId`, `sourceFilename`, and `confidence`. |

## Database Dependencies & Interactions

- **Direct Database Dependencies:** None. No database tables, views, packages, or procedures are queried or modified by the files in this directory.
- **Conceptual Domain Mapping:** Although currently mocked with hardcoded values (`matchedSupplierId: 44`, `matchedPropertyId: 1`), the response contract aligns with the property management payables domain—specifically suppliers (`RNT_SUPPLIERS_ALL` / `RNT_BU_SUPPLIERS`), properties (`RNT_PROPERTIES`), and accounts payable invoices (`RNT_ACCOUNTS_PAYABLE`).

## Submodules / Subdirectories

This directory contains no subdirectories.

## Maintenance & Modernization Notes

- **Replace Mock Implementation with Real OCR Service:** `ocr.post.ts` currently returns static placeholder data regardless of file contents. Replacing this stub will require forwarding the uploaded buffer/file to a vision/OCR service (or an internal service in `packages/server/src/ai/`) and parsing the model's structured output.
- **Input Validation & Security:** Before connecting to a live OCR provider, add validation for missing payloads, allowed MIME types (e.g., PDF, PNG, JPEG), file size limits, and user authentication/authorization.
- **Live Entity Matching:** Instead of returning hardcoded IDs (`matchedSupplierId`, `matchedPropertyId`), integrate entity resolution against the backend domain services (e.g., payables/supplier and property services) to look up actual supplier and property records based on the extracted name and address.
- **Error Handling & Observability:** Add explicit HTTP error responses (e.g., `400 Bad Request` for empty uploads, `502`/`503` for upstream OCR failures) and handle low-confidence extractions gracefully in the response schema.
