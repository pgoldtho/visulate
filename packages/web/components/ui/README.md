# UI Primitives (`packages/web/components/ui`)

## Functional Overview

The `packages/web/components/ui` directory houses the shared, reusable Vue 3 UI primitive component library for the `packages/web` Nuxt frontend. Styled with Tailwind CSS, these foundational building blocks provide consistent visual design, layout composition, form inputs, interactive controls, overlays, and tabular data presentation across all application views.

Each primitive family is organized into its own subdirectory with barrel exports so feature pages and domain-specific components can import clean, composable UI elements without duplicating styling or boilerplate.

## Files & Component Responsibilities

This directory contains no standalone source files at its root level (excluding this `README.md`). All component implementations and barrel exports are organized within the component subdirectories documented below.

## Database Dependencies & Interactions

**None.** This directory and all of its child UI primitive modules have **no direct database dependencies** and do not interact with any database tables, views, or stored procedures.

All components in this directory are strictly presentational. Domain data retrieved from the backend (e.g., property, tenancy, billing, or ledger records) is fetched by higher-level pages, layouts, or composables and passed down into these primitives via Vue props and slots.

## Submodules / Subdirectories

| Subdirectory | Exported Primitives | Description |
| :--- | :--- | :--- |
| [`badge/`](./badge) | `Badge` | Provides the reusable Vue 3 `Badge` UI primitive and its barrel export for displaying styled inline status indicators and labels with six Tailwind CSS variants and no database dependencies. |
| [`button/`](./button) | `Button` | Provides the reusable, Tailwind-styled Vue 3 `Button` UI primitive and its barrel export for the `packages/web` Nuxt frontend, with no direct database dependencies. |
| [`card/`](./card) | `Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter` | Provides a composable set of Tailwind-styled Vue 3 Card UI primitives with no database dependencies. |
| [`dialog/`](./dialog) | `Dialog`, `DialogContent`, `DialogHeader`, `DialogTitle`, `DialogDescription`, `DialogFooter` | Provides a reusable, Tailwind-styled suite of composable Vue 3 modal dialog UI primitives with no direct database dependencies. |
| [`input/`](./input) | `Input` | Provides the reusable, Tailwind-styled Vue 3 `Input` UI form primitive and its barrel export for the `packages/web` frontend with no direct database dependencies. |
| [`table/`](./table) | `Table`, `TableHeader`, `TableBody`, `TableRow`, `TableHead`, `TableCell` | Provides reusable, Tailwind-styled Vue 3 table UI primitives and barrel exports for rendering tabular data across the web frontend without any direct database dependencies. |

## Maintenance & Modernization Notes

- **Keep Primitives Domain-Agnostic:** Do not introduce API calls, business rules, or database-coupled data structures into `packages/web/components/ui`. Keep components driven purely by generic props, events, and slots so they remain reusable across all property management workflows.
- **Directory & Barrel Export Convention:** When adding new primitives (e.g., `select`, `tabs`, `tooltip`), follow the established pattern of creating a dedicated subdirectory containing the Vue 3 component(s) and an index barrel export.
- **Design System & Tailwind Consistency:** Changes to shared utility classes, focus states, or variant definitions here affect the entire frontend. Verify contrast, responsive behavior, and visual alignment across consuming pages when updating Tailwind tokens or component defaults.
- **Accessibility (a11y):** As primitives evolve—particularly interactive elements like `button`, `dialog`, and `input`—ensure keyboard navigation, focus management, and semantic ARIA attributes are preserved or enhanced without breaking existing slot/prop contracts.
