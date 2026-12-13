# Visulate Web Frontend (`packages/web`)

## Functional Overview

`packages/web` (`@visulate/web`) is the modern Nuxt 3 / Vue 3 web application for **Visulate Property Management**. It provides a responsive, Tailwind CSS and Radix Vue (`shadcn-vue`-style) user interface for managing real estate portfolios, accounting, billing, and AI-assisted workflows (such as the AI Intelligence Hub and Transaction Copilot).

Architecturally, the package serves two coordinated roles:
- **Client UI & State Layer:** Renders file-based Nuxt 3 routes (`pages/`), shared application chrome (`layouts/`), reusable UI/AI components (`components/`), and Pinia state stores (`stores/`), while providing permanent redirect middleware for legacy `.php` URLs (`middleware/` and `utils/`).
- **Backend-for-Frontend (BFF) Proxy:** Uses Nuxt's Nitro server (`server/`) to expose `/api/*` endpoints (with CORS enabled) that proxy requests to the backend application service configured via `BACKEND_API_URL` / `API_URL` (defaulting to `http://localhost:4004`, served by `packages/server`).

Key npm scripts defined in `package.json`:
- `npm run dev` — Starts the Nuxt development server (default port `3003`, host `0.0.0.0`).
- `npm run build` / `npm run generate` / `npm run preview` — Builds, statically generates, or previews the production bundle.
- `npm run test` / `npm run test:watch` — Runs Vitest unit tests in a `jsdom` environment.
- `npm run typecheck` — Runs `vue-tsc --noEmit` for static type verification.

---

## Files & Component Responsibilities

| File | Responsibility |
| :--- | :--- |
| `app.vue` | Minimal root Vue shell that mounts `<NuxtPage />` inside `<NuxtLayout>`. |
| `nuxt.config.ts` | Core Nuxt 3 configuration: registers `@nuxtjs/tailwindcss` and `@pinia/nuxt`, loads `~/assets/css/main.css`, configures component auto-imports (`.vue` under `~/components`), sets dev server host/port (`HOST`/`PORT`, defaulting to `0.0.0.0:3003`), configures server-only (`apiBackendUrl`) and public (`appName`, `apiBaseUrl`) runtime config, enables strict TypeScript, disables `experimental.appManifest`, and configures Nitro CORS rules on `/api/**`. |
| `package.json` | ESM package manifest for `@visulate/web` defining runtime dependencies (`nuxt`, `vue`, `vue-router`, `pinia`, `@pinia/nuxt`, `radix-vue`, `lucide-vue-next`, `class-variance-authority`, `clsx`, `tailwind-merge`), dev/test tooling (`tailwindcss`, `typescript`, `vue-tsc`, `vitest`, `@vue/test-utils`, `jsdom`), and lifecycle scripts. |
| `package-lock.json` | NPM lockfile pinning exact dependency versions for reproducible installs. |
| `tailwind.config.ts` | Tailwind CSS configuration enabling class-based dark mode (`darkMode: ['class']`), scanning Vue/TS/JS sources across the package, and mapping semantic theme color tokens (`background`, `foreground`, `primary`, `secondary`, `destructive`, `muted`, `accent`, `card`, `border`, `input`, `ring`) to HSL CSS custom properties. |
| `tsconfig.json` | Strict TypeScript configuration targeting `ESNext` with `Bundler` module resolution, Vue JSX preservation, and `@/*` / `~/*` path aliases pointing to `packages/web`. |
| `vitest.config.ts` | Vitest configuration using `@vitejs/plugin-vue` and `jsdom` with global test APIs enabled and path aliases for `@/`, `~/`, and `#imports` (redirected to `./tests/mocks/imports.ts` to mock Nuxt 3 auto-imports during unit tests). |

---

## Database Dependencies & Interactions

The root configuration and entrypoint files in `packages/web` have **no direct database dependencies**. All persistence, SQL queries, and database transactions are encapsulated in `packages/server` and `packages/database`, accessed indirectly by the frontend through Nitro's `/api/*` BFF endpoints (`runtimeConfig.apiBackendUrl`).

Across its subdirectories, only one indexed database object is associated with this package:

| Database Object | Type | Referenced In | Access & Usage |
| :--- | :--- | :--- | :--- |
| `PUBLIC.RNT_MENUS` | `TABLE` | `layouts/default.vue` | Drives the multi-level application navigation hierarchy and sidebar menu structure rendered by the primary layout (fetched via backend navigation APIs backed by `packages/server/src/domains/navigation/navigation.service.ts`, not via direct SQL from the browser). |

---

## Submodules / Subdirectories

- **`assets/`**: Top-level container for build-processed frontend presentation assets in `packages/web`, currently organizing global Tailwind CSS stylesheets and light/dark mode theme variables under `css/` with no direct database dependencies.
- **`components/`**: Root component directory for the `packages/web` Nuxt/Vue 3 frontend, organizing reusable Tailwind-styled UI primitives (`ui/`) and AI-powered workflow components (`ai/`) with no direct database dependencies.
- **`layouts/`**: Provides the primary Nuxt/Vue application layout (`default.vue`), rendering database-driven multi-level navigation backed by `RNT_MENUS`, a collapsible context-aware property and menu sidebar, mobile navigation, and the global Transaction Copilot modal.
- **`lib/`**: Provides shared frontend utility functions for the web application, currently exporting the `cn` helper in `utils.ts` for composing and merging Tailwind CSS class names using `clsx` and `tailwind-merge`, with no direct database dependencies.
- **`middleware/`**: Holds Nuxt route middleware for `packages/web`, currently providing a global middleware (`legacy-redirect.global.ts`) that permanently redirects legacy `.php` paths to their corresponding modern Nuxt routes with no direct database dependencies.
- **`pages/`**: Defines the root Nuxt 3 file-based routes for the web frontend—including the portfolio dashboard (`/`), AI Intelligence Hub (`/ai-assistant`), and navigation-aware catch-all fallback (`/[...slug]`)—while organizing feature pages into the `accounting`, `billing`, and `properties` subdirectories.
- **`server/`**: Root Nuxt/Nitro server directory for the `packages/web` application that hosts the Backend-for-Frontend (BFF) `/api/*` route hierarchy with no direct database dependencies.
- **`stores/`**: Implements the Pinia client-side state stores (`copilot`, `navigation`, and `properties`) that manage UI state, domain TypeScript interfaces, and backend API interactions for the Visulate web frontend without direct database access.
- **`tests/`**: Organizes the isolated Vitest unit test suites and Nuxt 3 composable mocks for the `packages/web` frontend across `components`, `mocks`, `pages`, and `stores`, validating UI components, Pinia state management, and page-level calculations without direct database dependencies.
- **`utils/`**: Provides shared frontend utilities for the Nuxt 3 web application, primarily mapping legacy Visulate PHP script entrypoints and obsolete routes to modern Nuxt 3 application paths without direct database dependencies.

---

## Maintenance & Modernization Notes

- **BFF & API Decoupling:** Keep all database access behind `packages/server` and route client requests through `server/api/*` using `runtimeConfig.apiBackendUrl` (`BACKEND_API_URL` or `API_URL`). Avoid introducing direct database clients into `packages/web`.
- **Legacy PHP Route Migration:** As legacy PHP screens are replaced by Nuxt pages under `pages/`, update the route mapping tables in `utils/` and verify `middleware/legacy-redirect.global.ts` so bookmarked `.php` URLs continue to redirect cleanly.
- **Navigation Schema Alignment:** Because `layouts/default.vue` and `stores/navigation` depend on menu structures derived from `RNT_MENUS` (and related `RNT_MENU_*` tables in the backend), any schema or API contract changes in `packages/server/src/domains/navigation/` should be coordinated with frontend layout and store tests.
- **Type Checking in CI:** `nuxt.config.ts` sets `typescript.strict: true` but disables in-build `typeCheck: false` for faster builds; always run `npm run typecheck` (`vue-tsc --noEmit`) alongside `npm run test` in CI pipelines.
- **Unit Test Isolation:** Vitest aliases `#imports` to `tests/mocks/imports.ts`. When adopting new Nuxt auto-imported composables in components, pages, or stores, add corresponding stubs to `tests/mocks/imports.ts` to keep unit tests isolated and deterministic.
- **Theming Consistency:** Theme tokens in `tailwind.config.ts` rely on CSS variables defined in `assets/css/main.css` with class-based dark mode. Changes to design tokens should be synchronized between both files.
