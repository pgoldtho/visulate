# Card UI Components (`packages/web/components/ui/card`)

## Functional Overview

This directory provides a composable set of presentational Vue 3 card components for the `packages/web` frontend application. Built following a shadcn-vue-style primitive pattern, these components establish a consistent, accessible container layout (header, title, description, content, and footer) styled with Tailwind CSS utility classes.

Each component accepts an optional `class` prop that is merged with its default Tailwind classes via the shared `cn` utility (`@/lib/utils`), allowing consumers to extend or override styling without duplicating layout structure.

### Typical Composition

```vue
<script setup lang="ts">
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from '@/components/ui/card'
</script>

<template>
  <Card>
    <CardHeader>
      <CardTitle>Title</CardTitle>
      <CardDescription>Supporting description text.</CardDescription>
    </CardHeader>
    <CardContent>
      Main body content.
    </CardContent>
    <CardFooter>
      Footer actions or metadata.
    </CardFooter>
  </Card>
</template>
```

## Files & Component Responsibilities

| File | Element | Default Styling & Responsibility |
| --- | --- | --- |
| `Card.vue` | `<div>` | Root card container providing rounded corners (`rounded-xl`), subtle border (`border border-slate-200`), white background (`bg-white`), dark text (`text-slate-950`), and elevation (`shadow-sm`). Accepts `class?: string` and renders default `<slot />`. |
| `CardHeader.vue` | `<div>` | Vertical flex header container (`flex flex-col space-y-1.5 p-6`) intended to wrap `CardTitle` and `CardDescription`. Accepts `class?: string` and renders default `<slot />`. |
| `CardTitle.vue` | `<h3>` | Semantic heading element styled with `font-semibold leading-none tracking-tight text-slate-900`. Accepts `class?: string` and renders default `<slot />`. |
| `CardDescription.vue` | `<p>` | Secondary muted subtitle/description text styled with `text-sm text-slate-500`. Accepts `class?: string` and renders default `<slot />`. |
| `CardContent.vue` | `<div>` | Primary body region with padding (`p-6 pt-0`) aligned with `CardHeader`. Accepts `class?: string` and renders default `<slot />`. |
| `CardFooter.vue` | `<div>` | Horizontal flex footer region (`flex items-center p-6 pt-0`) for actions, buttons, or summary metadata. Accepts `class?: string` and renders default `<slot />`. |
| `index.ts` | N/A | Barrel module re-exporting `Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, and `CardFooter` as named exports. |

## Database Dependencies & Interactions

**None.** All files in this directory are purely presentational UI primitives with no direct database, API, or domain-service dependencies. Any data displayed within cards is injected by parent views or feature components via Vue slots.

## Submodules / Subdirectories

This directory contains no subdirectories.

## Maintenance & Modernization Notes

- **Theming & Design Tokens:** Components currently use hardcoded Tailwind `slate` palette classes (e.g., `border-slate-200`, `bg-white`, `text-slate-950`, `text-slate-500`) rather than semantic CSS variable tokens (e.g., `bg-card`, `text-card-foreground`, `text-muted-foreground`). If dark mode or theme switching is introduced, migrate these classes to semantic design tokens in a single pass across all six components.
- **Prop Typing Consistency:** `Card.vue` defines an explicit `interface Props { class?: string }` while the subcomponents use inline generic typing (`defineProps<{ class?: string }>()`). If broader Vue class-binding support (arrays/objects via `HTMLAttributes['class']`) is desired, update all components consistently to use `HTMLAttributes['class']` from `vue`.
- **Accessibility:** `CardTitle.vue` always renders an `<h3>` tag. When placing cards inside deeply nested page sections or top-level landmarks, ensure heading hierarchy remains semantically valid or consider adding an optional `as` prop if configurable heading levels become necessary.
- **Shared Utility Coupling:** All components depend on `@/lib/utils` exporting `cn`. Changes to path aliases or the class-merging utility will affect every component in this directory.
