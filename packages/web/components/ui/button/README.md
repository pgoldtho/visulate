# Button UI Component (`packages/web/components/ui/button`)

## Functional Overview

This directory contains the reusable `Button` UI primitive for the Nuxt/Vue web frontend (`packages/web`). It provides a consistent, styled interactive button component supporting multiple visual variants, sizes, custom Tailwind CSS class merging via `@/lib/utils`, and link-based navigation through `<NuxtLink>` when a `to` target is supplied.

## Files & Component Responsibilities

| File | Description |
| :--- | :--- |
| `Button.vue` | Vue 3 `<script setup lang="ts">` component implementing the button UI primitive. Accepts `variant` (`default`, `destructive`, `outline`, `secondary`, `ghost`, `link`), `size` (`default`, `sm`, `lg`, `icon`), `as` (defaults to `'button'`), `to`, `disabled`, and `class` props. Computes Tailwind CSS styling classes dynamically and supports rendering as a `<NuxtLink>` for navigation or as a standard button/element. |
| `index.ts` | Barrel export module that re-exports `Button.vue` as the named export `Button` for clean imports across the web application. |

## Database Dependencies & Interactions

None. This module is a purely presentational frontend UI component with no direct dependencies on database tables, views, functions, or backend services.

## Submodules / Subdirectories

None.

## Maintenance & Modernization Notes

- **Design System & Styling:** Visual variants currently use hard-coded Tailwind color utility classes (e.g., `indigo-*`, `rose-*`, `slate-*`). If migrating to CSS variable-based semantic theme tokens (such as standard `shadcn-vue` / Radix Vue themes), update `variantClasses` in `Button.vue` to reference semantic tokens (e.g., `bg-primary`, `bg-destructive`) so styling changes propagate globally.
- **Class Merging:** The component relies on the `cn` utility from `@/lib/utils` for merging consumer-supplied `class` overrides with computed variant and size classes.
- **Accessibility & Polymorphism:** When extending the `as` or `to` rendering logic, ensure proper HTML semantics, focus-visible styling, and keyboard/screen-reader accessibility for both native `<button>` elements and `<NuxtLink>` anchors (especially when `disabled` is `true`).
