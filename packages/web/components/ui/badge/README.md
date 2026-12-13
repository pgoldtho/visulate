# Badge UI Component (`packages/web/components/ui/badge`)

## Functional Overview

This directory implements the reusable `Badge` UI primitive for the web frontend (`packages/web`). It renders compact, styled inline status indicators, tags, and labels using Vue 3 (`<script setup lang="ts">`) and Tailwind CSS utility classes. Consistent with a shadcn-vue–style component library architecture, it uses the shared `cn` utility (`@/lib/utils`) to safely merge default styling, variant classes, and caller-provided class overrides.

### Supported Variants & Props

| Prop | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `variant` | `'default' \| 'secondary' \| 'destructive' \| 'outline' \| 'success' \| 'warning'` | `'default'` | Controls the visual color theme of the badge (indigo, slate, rose, outlined slate, emerald, or amber). Falls back to `default` if an unrecognized value is provided. |
| `class` | `string` | `undefined` | Optional additional Tailwind CSS classes merged onto the root `<div>` via `cn()`. |

Content is passed through the default Vue `<slot />`.

## Files & Component Responsibilities

| File | Responsibility |
| :--- | :--- |
| `Badge.vue` | Vue 3 Single-File Component (SFC) defining the `Badge` component, its TypeScript `Props` interface, computed variant-to-Tailwind-class mappings, and slotted `<div>` template. |
| `index.ts` | Barrel export module re-exporting `Badge.vue` as the named export `Badge` for clean directory-level imports. |

## Database Dependencies & Interactions

**None.** This is a pure presentational UI component with no direct database queries, API calls, or coupling to database tables, views, or PL/SQL packages. Any domain status values displayed inside a badge (such as lease status, payment status, or AR aging buckets) are passed in by parent views or feature components.

## Submodules / Subdirectories

None. This directory contains no subdirectories.

## Maintenance & Modernization Notes

- **Design System Consistency:** Variant styles currently hardcode specific Tailwind palette utilities (`bg-indigo-600`, `bg-rose-600`, `bg-emerald-100`, `bg-amber-100`, `bg-slate-100`), while the focus ring references a semantic CSS token (`focus:ring-ring`). If adopting full theme/dark-mode tokens across `packages/web/components/ui`, consider migrating hardcoded colors to semantic CSS variables and/or `class-variance-authority` (`cva`) for uniform variant management.
- **Accessibility:** The root element is currently a non-interactive `<div>` with focus ring classes (`focus:outline-none focus:ring-2`). If badges are used interactively or to announce dynamic status changes, ensure callers provide appropriate ARIA attributes (e.g., `role="status"`) or wrap interactive badges in semantic `<button>`/`<a>` elements.
- **Type Safety:** Keep `Props['variant']` in sync with the `variants` record in `Badge.vue` (typing the map as `Record<NonNullable<Props['variant']>, string>` can prevent drift when adding or removing variants).
