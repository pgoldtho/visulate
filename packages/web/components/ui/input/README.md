# Input UI Component (`packages/web/components/ui/input`)

## Functional Overview

This directory provides a reusable, styled form input primitive (`Input`) for the Vue 3 web frontend (`packages/web`). It wraps the native HTML `<input>` element with consistent Tailwind CSS styling, `v-model` two-way binding support, optional custom class merging via `@/lib/utils`, and automatic numeric coercion when `type="number"`.

## Files & Component Responsibilities

| File | Responsibility |
| --- | --- |
| `Input.vue` | Vue 3 `<script setup lang="ts">` single-file component rendering a styled `<input>` element. Supports `modelValue`, `defaultValue`, `type` (default `'text'`), `placeholder`, `disabled` (default `false`), and `class` props; emits `update:modelValue` on user input (casting to `Number` when `type === 'number'`); merges Tailwind utility classes via `cn` from `@/lib/utils`. |
| `index.ts` | Barrel export module that re-exports `Input.vue` as the named export `Input` for clean consumer imports. |

### Component Interface (`Input.vue`)

- **Props:**
  - `modelValue?: string | number` — Controlled value for `v-model` binding.
  - `defaultValue?: string | number` — Fallback display value when `modelValue` is `null` or `undefined`.
  - `type?: string` — Native HTML input type (defaults to `'text'`).
  - `placeholder?: string` — Placeholder text displayed when empty.
  - `disabled?: boolean` — Disables user interaction and applies disabled styling (defaults to `false`).
  - `class?: string` — Additional Tailwind or CSS classes merged onto the root `<input>` element via `cn()`.
- **Events:**
  - `update:modelValue(val: string | number)` — Emitted on the native `input` event.

## Database Dependencies & Interactions

This module is a pure frontend presentation primitive and has **no direct database dependencies** or backend service interactions.

## Submodules / Subdirectories

This directory contains no subdirectories.

## Maintenance & Modernization Notes

- **Empty Numeric Input Behavior:** In `Input.vue`, `onInput` converts values using `props.type === 'number' ? Number(target.value) : target.value`. Clearing a numeric input yields `target.value === ''`, which `Number('')` coerces to `0`. If forms need to distinguish between an empty field and `0`, handle `target.value === ''` explicitly (e.g., emitting `''` or `undefined`).
- **Vue 3.4+ `defineModel`:** The manual `modelValue` prop and `update:modelValue` emit boilerplate can be simplified with `defineModel<string | number>()` if the project standardizes on Vue 3.4+ macros.
- **Native Attribute Typing & Accessibility:** While Vue 3 automatically forwards fallthrough attributes (`id`, `name`, `required`, `readonly`, `min`, `max`, `step`, `aria-*`) to the single root `<input>`, explicitly extending `InputHTMLAttributes` or documenting supported native attributes improves TypeScript autocompletion and accessibility ergonomics.
- **Design System Tokenization:** Styling currently uses hardcoded Tailwind color utilities (`border-slate-300`, `placeholder:text-slate-400`, `focus-visible:ring-indigo-500`). If dark mode or theme tokens are introduced across `packages/web/components/ui`, migrate these to semantic theme variables.
