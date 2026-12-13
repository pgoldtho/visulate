# Web Assets: CSS (`packages/web/assets/css`)

## Functional Overview

The `packages/web/assets/css` directory contains the global stylesheet entry point and design system theme tokens for the web frontend application (`packages/web`). It initializes Tailwind CSS layers (`base`, `components`, and `utilities`) and defines semantic HSL CSS custom properties for both light (`:root`) and dark (`.dark`) color schemes.

## Files & Component Responsibilities

| File | Size | Responsibility |
| :--- | :--- | :--- |
| `main.css` | 1,541 bytes | Entry stylesheet importing Tailwind CSS (`@tailwind base`, `@tailwind components`, `@tailwind utilities`) and defining `@layer base` semantic design tokens (`--background`, `--foreground`, `--card`, `--popover`, `--primary`, `--secondary`, `--muted`, `--accent`, `--destructive`, `--border`, `--input`, `--ring`, and `--radius`) for light (`:root`) and dark (`.dark`) themes. |

## Database Dependencies & Interactions

This directory contains static frontend styling assets and has **no direct database dependencies** or interactions with Oracle/PostgreSQL tables, views, or procedures.

## Submodules / Subdirectories

This directory contains no subdirectories.

## Maintenance & Modernization Notes

- **Tailwind Configuration Alignment**: The CSS custom properties defined in `main.css` use space-separated HSL values (following the shadcn/Tailwind CSS variable convention). Ensure any changes to token names or formats stay synchronized with the frontend's Tailwind configuration and UI component library.
- **Light & Dark Theme Parity**: When adding or modifying semantic color variables under `:root`, provide matching definitions under the `.dark` selector to preserve contrast and visual consistency across color modes.
- **Scoping Custom Styles**: Keep global base resets and tokens inside `@layer base` so utility classes retain expected CSS specificity and override behavior.
