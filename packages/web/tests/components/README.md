# Web Component Unit Tests (`packages/web/tests/components`)

## Functional Overview

This directory contains Vitest unit test suites for Vue UI components in the `packages/web` frontend application. The tests verify component rendering, state management, and user interaction flows in isolation using `@vue/test-utils`, Pinia store instances, and lightweight stubs for shared UI primitives (such as `Card`, `Dialog`, `Button`, `Input`, and `Badge`).

Currently, this suite focuses on AI-assisted workflow components under `@/components/ai`, validating vendor bill intake/extraction review and natural-language transaction copilot modal behaviors.

## Files & Component Responsibilities

| File | Component Under Test | Responsibilities & Test Coverage |
| :--- | :--- | :--- |
| `BillIntakeDropzone.spec.ts` | `@/components/ai/BillIntakeDropzone.vue` | Verifies that the bill upload dropzone renders expected prompts and accepted file format instructions (`PDF`, `PNG`, `JPG`, `HEIC`), handles drag-and-drop UI states, and renders extracted bill review fields when parsed invoice data (e.g., `supplierName`) is populated on the component instance. |
| `TransactionCopilotModal.spec.ts` | `@/components/ai/TransactionCopilotModal.vue` | Initializes an isolated Pinia store (`useCopilotStore` from `@/stores/copilot`) before each test and verifies modal visibility lifecycle—ensuring the dialog is closed by default, opens reactively when `copilotStore.openModal(...)` is invoked, and binds the prompt text state to the modal UI. |

## Database Dependencies & Interactions

**Direct Database Dependencies:** None.

Both test files (`BillIntakeDropzone.spec.ts` and `TransactionCopilotModal.spec.ts`) have no indexed database dependencies (`[]`). They execute purely as isolated frontend unit tests without database connections, SQL queries, or live backend API calls.

*Note on Domain Context:* While the tests themselves do not access the database, the components they validate support frontend workflows that interact via backend APIs with accounts payable and payment recording flows (such as `packages/server/src/ai/transaction_copilot.service.ts`, which maps to `PUBLIC.RNT_PAYMENTS`).

## Submodules / Subdirectories

None. This directory contains no subdirectories.

## Maintenance & Modernization Notes

- **UI Primitive Stubbing:** Both specs define inline `global.stubs` for shared UI wrapper components (`Card*`, `Dialog*`, `Button`, `Input`, `Badge`). When updating the underlying UI component library props or emitted events (for example, `modelValue` / `update:modelValue` or `open`), keep these test stubs synchronized or extract a shared test helper to avoid duplication across component specs.
- **Avoid Coupling to Internal Component State:** `BillIntakeDropzone.spec.ts` currently mutates internal component state via `(wrapper.vm as any).extractedBill`. During refactoring, prefer driving component state through public props, user events, or mocked service/composable responses so tests remain resilient to internal `<script setup>` implementation changes.
- **Store Isolation:** `TransactionCopilotModal.spec.ts` resets Pinia via `setActivePinia(createPinia())` in `beforeEach`. Maintain this pattern for any new store-connected component tests to prevent cross-test state leakage.
- **Expanding Coverage:** As additional AI and core property management Vue components are added to `packages/web/components`, colocate or add matching `*.spec.ts` test files here covering both happy-path rendering and API error/loading states.
