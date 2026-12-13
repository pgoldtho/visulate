# Table UI Components (`packages/web/components/ui/table`)

## Functional Overview

This directory provides a composable set of reusable Vue 3 (`<script setup lang="ts">`) table primitives styled with Tailwind CSS utility classes (following the shadcn-vue design pattern). Each component wraps a native semantic HTML table element (`<table>`, `<thead>`, `<tbody>`, `<tr>`, `<th>`, `<td>`) with consistent spacing, borders, hover/selection states, and horizontal overflow handling, while allowing callers to merge custom classes via the `cn` utility from `@/lib/utils`.

These primitives are purely presentational UI building blocks used across the `packages/web` frontend to render tabular data cleanly and consistently.

## Files & Component Responsibilities

| File | Element / Export | Responsibility |
| :--- | :--- | :--- |
| `Table.vue` | `<table>` (`Table`) | Root table component wrapped in a `relative w-full overflow-auto` container for responsive horizontal scrolling. Applies base typography (`text-sm`) and full-width layout, accepting an optional `class` prop. |
| `TableHeader.vue` | `<thead>` (`TableHeader`) | Semantic table header group styled with a subtle slate background (`bg-slate-50/75`) and bottom borders on nested rows (`[&_tr]:border-b border-slate-200`). Accepts an optional `class` prop. |
| `TableBody.vue` | `<tbody>` (`TableBody`) | Semantic table body container that removes the bottom border from the final row (`[&_tr:last-child]:border-0`). Accepts an optional `class` prop. |
| `TableRow.vue` | `<tr>` (`TableRow`) | Styled table row with a bottom border (`border-b border-slate-200`), smooth color transitions, hover highlighting (`hover:bg-slate-50/50`), and selected state styling via `data-[state=selected]:bg-slate-100`. Accepts an optional `class` prop. |
| `TableHead.vue` | `<th>` (`TableHead`) | Header cell with fixed height (`h-10`), horizontal padding (`px-4`), left-aligned medium-weight slate text, and checkbox padding adjustments (`[&:has([role=checkbox])]:pr-0`). Accepts an optional `class` prop. |
| `TableCell.vue` | `<td>` (`TableCell`) | Standard data cell with uniform padding (`p-4`), vertical middle alignment (`align-middle`), and checkbox padding adjustments (`[&:has([role=checkbox])]:pr-0`). Accepts an optional `class` prop. |
| `index.ts` | Barrel exports | Re-exports `Table`, `TableHeader`, `TableBody`, `TableRow`, `TableHead`, and `TableCell` as named exports for simplified imports. |

### Example Usage

```vue
<script setup lang="ts">
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@/components/ui/table'
</script>

<template>
  <Table>
    <TableHeader>
      <TableRow>
        <TableHead>Property</TableHead>
        <TableHead class="text-right">Balance</TableHead>
      </TableRow>
    </TableHeader>
    <TableBody>
      <TableRow>
        <TableCell>123 Main St</TableCell>
        <TableCell class="text-right">$1,200.00</TableCell>
      </TableRow>
    </TableBody>
  </Table>
</template>
```

## Database Dependencies & Interactions

**None.** This module consists exclusively of stateless, presentational frontend UI components and has no direct dependencies on database tables, views, packages, or backend services. Data displayed within these tables is fetched and passed in by parent pages or domain feature components.

## Submodules / Subdirectories

This directory contains no subdirectories.

## Maintenance & Modernization Notes

- **Styling & Theme Tokens:** Current components use hardcoded Tailwind slate palette classes (e.g., `border-slate-200`, `text-slate-500`, `bg-slate-50/75`). If dark mode or semantic CSS variable theming (e.g., `border-border`, `text-muted-foreground`) is introduced across `packages/web`, update these classes consistently across all six `.vue` files.
- **Attribute Inheritance & `Table.vue`:** Because `Table.vue` wraps `<table>` inside a `<div>`, fallthrough HTML attributes (such as `aria-*` or `id`) apply to the outer wrapper `<div>` rather than the inner `<table>`. If direct attribute binding to `<table>` is required, consider using `defineOptions({ inheritAttrs: false })` with `v-bind="$attrs"` on the `<table>` element.
- **Additional Semantic Primitives:** If tables require footers (`<tfoot>`), captions (`<caption>`), or standardized empty states, add `TableFooter.vue`, `TableCaption.vue`, or `TableEmpty.vue` here and export them through `index.ts`.
- **Prop Typing:** Currently `class` is typed as `string`. If consumers need to pass Vue array/object class bindings, widen the prop type to `HTMLAttributes['class']` from `vue` (compatible with `clsx`/`tailwind-merge` inside `cn`).
