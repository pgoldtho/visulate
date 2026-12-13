# Web Test Mocks (`packages/web/tests/mocks`)

## Functional Overview

This directory provides test mocks for the `packages/web` Nuxt 3 frontend test suite running under Vitest. Because Nuxt 3 relies heavily on build-time auto-imports (such as `#imports` composables for routing and data fetching), these lightweight stubs allow Vue components, layouts, and pages to be unit-tested in isolation without booting the full Nuxt framework runtime.

## Files & Component Responsibilities

| File | Responsibility |
| --- | --- |
| `imports.ts` | Provides minimal Vitest mocks for core Nuxt 3 auto-imported composables using Vue reactivity primitives (`ref`). |

### Exported Mocks in `imports.ts`

- **`useRoute()`**: Returns a static route object (`{ path: '/', params: { id: '1' }, query: {} }`) for components that inspect route parameters or query strings.
- **`useAsyncData(key, fn)`**: Executes the provided async loader `fn`, wraps the result in a Vue `ref` (`data`), tracks loading state via `pending` (`ref(false)`), and exposes a `refresh()` method to re-run `fn` and update `data`.
- **`useFetch(url)`**: Accepts either a static URL or a getter function, resolves it, and delegates to `useAsyncData` invoking `(globalThis as any).$fetch(...)`.
- **`navigateTo(to)`**: Stubs programmatic navigation by returning `Promise.resolve(to)`.

## Database Dependencies & Interactions

This directory has **no direct database dependencies**.

- Indexed database objects for `packages/web/tests/mocks/imports.ts`: None.
- Data-fetching calls made through `useFetch` are routed to a mocked `globalThis.$fetch` function rather than querying the backend API or PostgreSQL/Oracle database directly.

## Submodules / Subdirectories

None. This directory currently contains no subdirectories.

## Maintenance & Modernization Notes

- **Composable Parity**: As components in `packages/web` adopt additional Nuxt 3 composables (e.g., `useRouter`, `useState`, `useRuntimeConfig`, `useCookie`) or rely on additional return properties from `useAsyncData`/`useFetch` (such as `error`, `status`, or `execute` and request `options`), `imports.ts` will need to be extended to maintain test compatibility.
- **Global `$fetch` Coupling**: `useFetch` assumes tests configure `(globalThis as any).$fetch` before execution; ensure test setup files stub and reset `$fetch` between tests to prevent cross-test leakage.
- **Minor Cleanup**: `imports.ts` currently imports `computed` from `vue` without referencing it; this unused import can be removed or re-exported if needed by tests.
- **Test Runner Evolution**: If integration-level Nuxt testing becomes necessary (e.g., testing middleware, plugins, or SSR hydration), consider adopting `@nuxt/test-utils` alongside or in place of manual `#imports` stubs.
