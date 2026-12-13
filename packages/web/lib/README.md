# Web Frontend Utility Library (`packages/web/lib`)

## Functional Overview
The `packages/web/lib` directory provides shared, lightweight frontend utility functions used across the `packages/web` application. It currently houses the CSS class-name merging utility used by UI components and layouts to compose conditional Tailwind CSS classes cleanly and resolve style conflicts deterministically.

## Files & Component Responsibilities

| File | Description & Responsibilities |
| :--- | :--- |
| `utils.ts` | Exports the `cn(...inputs: ClassValue[]): string` helper function. Combines `clsx` for conditional class composition with `tailwind-merge` (`twMerge`) to deduplicate and resolve conflicting Tailwind CSS utility classes. |

## Database Dependencies & Interactions
None. Files in `packages/web/lib` contain pure frontend utility logic with no direct dependencies on database tables, views, functions, or backend persistence layers.

## Submodules / Subdirectories
This directory does not currently contain any subdirectories.

## Maintenance & Modernization Notes
- **Tailwind CSS Upgrades:** Because `cn` relies on `tailwind-merge`, keep `tailwind-merge` aligned with the installed Tailwind CSS major version and any custom theme tokens so conflicting utility classes continue to merge accurately.
- **Separation of Concerns:** Keep utilities in this directory stateless, presentation-focused, and free of API or database coupling. Domain-specific business logic and data fetching should remain in backend services (`packages/server`) or dedicated frontend composables/stores.
- **Extensibility:** If additional shared helpers (such as currency, date, or string formatting utilities) are added here, ensure they are strictly typed with TypeScript and covered by unit tests.
