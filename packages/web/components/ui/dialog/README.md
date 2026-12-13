# Dialog UI Components (`packages/web/components/ui/dialog`)

## Functional Overview

This directory provides a composable set of modal dialog UI primitives for the Vue 3 web frontend (`packages/web`). Following a shadcn-vue–style compositional pattern, it separates modal state and overlay rendering (`Dialog`) from structural presentation elements (`DialogContent`, `DialogHeader`, `DialogTitle`, `DialogDescription`, and `DialogFooter`).

All subcomponents accept an optional `class` prop merged via the shared `cn` utility (`@/lib/utils`), allowing consumers across the application to customize Tailwind CSS styling without modifying the base primitives.

### Typical Usage

```vue
<script setup lang="ts">
import { ref } from 'vue'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'

const isOpen = ref(false)
</script>

<template>
  <Dialog v-model:open="isOpen">
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Confirm Action</DialogTitle>
        <DialogDescription>This action cannot be undone.</DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <button @click="isOpen = false">Cancel</button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
```

## Files & Component Responsibilities

| File | Responsibility | Key Props / Emits / Exports |
| --- | --- | --- |
| `Dialog.vue` | Root modal container that conditionally renders (`v-if="open"`) a blurred full-screen backdrop and a centered, vertically scrollable viewport wrapper around its default slot. | **Props:** `open?: boolean` (default `false`)<br>**Emits:** `update:open(val: boolean)` |
| `DialogContent.vue` | Styled modal card surface (`max-w-lg`, rounded corners, white background, shadow, and border) that stops click event propagation (`@click.stop`) and wraps modal body content. | **Props:** `class?: string` |
| `DialogHeader.vue` | Layout container for the dialog header section with vertical spacing and responsive text alignment (`text-center sm:text-left`). | **Props:** `class?: string` |
| `DialogTitle.vue` | Renders the dialog heading (`<h2>`) with standardized typography (`text-lg font-semibold text-slate-900`). | **Props:** `class?: string` |
| `DialogDescription.vue` | Renders secondary descriptive copy (`<p>`) in muted text (`text-sm text-slate-500`). | **Props:** `class?: string` |
| `DialogFooter.vue` | Action bar container separated by a top border (`border-t border-slate-100`), stacking buttons vertically on mobile (`flex-col-reverse`) and aligning them horizontally to the right on larger viewports. | **Props:** `class?: string` |
| `index.ts` | Barrel module re-exporting all six dialog components as named exports for simplified imports. | **Exports:** `Dialog`, `DialogContent`, `DialogHeader`, `DialogTitle`, `DialogDescription`, `DialogFooter` |

## Database Dependencies & Interactions

**None.** This directory contains purely presentational frontend UI components with no direct or indexed dependencies on database tables, views, functions, or backend API services.

## Submodules / Subdirectories

This directory has no subdirectories.

## Maintenance & Modernization Notes

- **Accessibility (a11y) Enhancements:** The current implementation uses generic `<div>` wrappers without ARIA semantics or keyboard interactions. When hardening for production accessibility, consider adding `role="dialog"`, `aria-modal="true"`, `aria-labelledby`/`aria-describedby` bindings, focus trapping, focus restoration on close, and `Escape` key dismissal—or backing these wrappers with an accessible headless primitive (e.g., Reka UI / Radix Vue).
- **Backdrop Click Dismissal Behavior:** In `Dialog.vue`, the `@click="emit('update:open', false)"` handler is attached to the backdrop `<div>`, while the sibling scroll wrapper (`fixed inset-0 z-50 overflow-y-auto`) spans the entire viewport above it. Because `DialogContent.vue` already includes `@click.stop`, moving the dismiss click handler onto the outer scroll/centering container ensures clicks outside the modal card reliably close the dialog.
- **Stacking Context & Body Scroll Lock:** Wrapping the modal markup in Vue's `<Teleport to="body">` prevents parent `overflow` or `transform` styles from clipping or mispositioning the dialog, and toggling body scroll lock while `open` is `true` avoids background page scrolling.
- **Styling Consistency:** Keep all styling overrides routed through `cn()` from `@/lib/utils` so Tailwind utility conflicts are resolved predictably across consuming views.
