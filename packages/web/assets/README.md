# Web Frontend Assets (`packages/web/assets`)

## Functional Overview
The `packages/web/assets` directory houses build-processed static and presentation assets for the web frontend (`packages/web`). It organizes global styling and theming resources—such as Tailwind CSS entry points and theme tokens—separating visual presentation from page layouts, UI components, and backend application logic.

## Files & Component Responsibilities
This directory contains no direct source files at its root level. All assets are organized into topic-specific subdirectories (currently `css/`).

## Database Dependencies & Interactions
This directory and its subdirectories have **no direct database dependencies**. All files under `packages/web/assets` are purely client-side presentation and styling resources and do not interact with database tables, views, functions, or backend services.

## Submodules / Subdirectories
| Subdirectory | Summary |
| :--- | :--- |
| [`css/`](./css/) | Provides the global Tailwind CSS entry stylesheet (`main.css`) and semantic HSL theme variables supporting light and dark modes for the web frontend, with no direct database dependencies. |

## Maintenance & Modernization Notes
- **Asset Organization**: Place additional build-processed frontend assets (e.g., custom fonts, SVG icons, or processed images) in dedicated subdirectories alongside `css/` so the bundler can optimize and hash them cleanly.
- **Design Token Consistency**: Prefer updating semantic HSL theme variables in `css/` rather than introducing hardcoded color values in Vue components or layouts, ensuring uniform light and dark mode behavior across the application.
- **Separation of Concerns**: Keep this directory strictly limited to presentation assets without introducing business logic or API/database coupling.
