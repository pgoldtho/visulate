# AI Frontend Components (`packages/web/components/ai`)

## Functional Overview

The `packages/web/components/ai` directory contains Vue 3 single-file components that power the AI-assisted workflows in the web frontend. These components provide natural-language and document-driven entry points for property management accounting tasks, reducing manual data entry for bills, invoices, utility charges, and rent payments.

Built with Vue 3 `<script setup lang="ts">`, Tailwind/shadcn-style UI primitives (`@/components/ui/*`), `lucide-vue-next` icons, and Pinia state management, these components act as presentation and interaction layers that delegate OCR processing, entity matching, and transaction parsing to backend API endpoints and Pinia stores.

---

## Files & Component Responsibilities

| File | Responsibility | Key Exports / Integrations |
| :--- | :--- | :--- |
| `BillIntakeDropzone.vue` | Provides a drag-and-drop / file-upload interface for submitting supplier bills and invoices for AI OCR extraction. Manages upload, loading (`isAnalyzing`), error, and submission states, and renders extracted bill metadata for review and posting. | Exports the `ExtractedBill` TypeScript interface (`supplierName`, `invoiceNumber`, `invoiceDate`, `dueDate`, `totalAmount`, `propertyAddress`, `matchedSupplierId`, `matchedPropertyId`). Posts `FormData` (`document`) to `/api/ai/document-intake/ocr` via `$fetch`. |
| `TransactionCopilotModal.vue` | Renders the **AI Transaction Copilot** modal dialog that enables users to enter plain-English prompts to record rent payments, utility charges, or invoices. Binds dialog visibility and workflow state to the Pinia copilot store. | Uses `useCopilotStore` (`@/stores/copilot`) and exposes `open()` and `close()` methods via `defineExpose` for programmatic control by parent layouts or pages. |

---

## Database Dependencies & Interactions

### Direct Database Dependencies
- **None.** Both components in this directory are strictly client-side Vue components and do not execute SQL queries or connect directly to the database.

### Indirect Database Interactions (via Backend APIs & Services)
Although no database objects are directly mapped to files in this directory, the backend workflows triggered by these components interact with core property management tables:

- **`TransactionCopilotModal.vue` → Copilot Store & Backend Service (`packages/server/src/ai/transaction_copilot.service.ts`)**:
  - Natural-language payment and transaction requests flow through the copilot backend service, which is indexed against `PUBLIC.RNT_PAYMENTS` (and coordinates with accounting/billing domain services for recording transactions).
- **`BillIntakeDropzone.vue` → `/api/ai/document-intake/ocr` & Payables Intake**:
  - Extracted invoice payloads include `matchedSupplierId` and `matchedPropertyId`, reflecting backend matching against supplier and property records (e.g., `PUBLIC.RNT_SUPPLIERS_ALL`, `PUBLIC.RNT_PROPERTIES`) and subsequent accounts payable posting (`PUBLIC.RNT_ACCOUNTS_PAYABLE`).

---

## Submodules / Subdirectories

This directory contains no subdirectories.

---

## Maintenance & Modernization Notes

- **API Contract Alignment**: The `ExtractedBill` interface defined in `BillIntakeDropzone.vue` must stay synchronized with the response schema of `POST /api/ai/document-intake/ocr`. Consider moving shared AI DTO interfaces into a shared TypeScript types package/module to prevent frontend-backend schema drift.
- **Store & Dialog Decoupling**: `TransactionCopilotModal.vue` delegates state directly to `useCopilotStore` while also exposing `open`/`close` via `defineExpose`. When refactoring navigation or global command palettes, prefer a single activation pattern (Pinia store actions or imperative modal refs) to keep modal lifecycle management predictable.
- **Upload Validation & UX Resilience**: Ensure client-side validation (file types, size limits) and clear error handling remain aligned with backend OCR endpoint limits when adding support for multi-page PDFs or batch bill uploads.
- **UI Primitive Consistency**: Both components depend on internal UI primitives (`@/components/ui/card`, `dialog`, `button`, `input`, `badge`) and `lucide-vue-next`; upgrades to the design system or UI component library should be tested against both AI workflows.
