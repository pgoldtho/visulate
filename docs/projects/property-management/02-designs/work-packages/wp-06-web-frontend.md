---
id: wp-06-web-frontend
title: "Work Package 06: Responsive Nuxt 3 / Vue 3 / shadcn-vue UI & Management Dashboard"
status: in_progress
phase: implementation
slug: property-management
target_repo: visulate
branch: feat/wp-06-web-frontend
design_doc: docs/projects/property-management/02-designs/02-application-services-tdd.md
dependencies:
  - wp-03-backend-domain-services
scope:
  - frontend
  - ui
  - vue
  - nuxt
  - tailwind
  - shadcn-vue
  - navigation
  - rbac
---

# Work Package 06: Responsive Nuxt 3 / Vue 3 / shadcn-vue UI & Management Dashboard

## 1. Objective & Deliverables Overview

Build the modern, responsive web application using **Nuxt 3** (Vue 3 with Composition API `<script setup lang="ts">`), **Tailwind CSS**, and **shadcn-vue** (Radix Vue primitives). This modern frontend completely replaces all 179 legacy Smarty templates (`code/php/templates/`) and Oracle database-driven menus (`RNT_MENUS*`) with:
1. **A 3-Tier Dynamic Navigation System** (Level 1 Root Tabs, Level 2 Subtabs, and Level 3 Contextual Side Menus) replicating legacy Oracle navigation fidelity with modern client-side reactivity.
2. **Runtime Role Persona Switching (RBAC)** allowing users to toggle between operational personas (`ADMIN`, `MANAGER`, `OWNER`, `BOOKKEEPING`, `BUYER`) without re-authenticating, instantly adjusting navigation visibility and available workflows.
3. **Business Unit / Portfolio Hierarchy Context** providing global portfolio filtering across master holding entities and child operating units based on the `rnt_business_units.parent_business_id` adjacency list tree.
4. **Decoupled Architecture**: Primary dependency on **WP-03 (Core Backend Domain Services)** for core domain APIs, business units, and navigation. Accounting and AI features are cleanly scoped to dedicated child views (`pages/billing/*`, `pages/accounting/*`, and `pages/ai-assistant.vue`), enabling the frontend application shell, portfolio selector, 3-tier navigation system, and property/tenant views to be developed, tested, and shipped independently of WP-04 and WP-05.

### Key Target Files in `packages/web/`:
1. `nuxt.config.ts`: Nuxt 3 configuration enabling `@nuxtjs/tailwindcss`, `@pinia/nuxt`, shadcn-vue aliases, Nitro API proxy, and port configuration (`PORT=3003`).
2. `layouts/default.vue`: Core application shell featuring the global header, Business Unit Portfolio hierarchy switcher, Role Persona switcher, 3-tier navigation bars (L1 root tabs, L2 subtabs bar, L3 contextual sidebar), AI Copilot launcher, and user profile pill.
3. `stores/navigation.ts`: Pinia store managing active role personas, dynamic 3-tier navigation trees (`tabs`, `subtabs`, `l3Menus`), active route tracking, and role-based client routing guards.
4. `stores/properties.ts`: Pinia store managing portfolio selection, business unit hierarchy lists, property caching, and reactive occupancy/gross-rent aggregates.
5. `server/api/v1/navigation/[...].ts`: Nitro server engine routes proxying navigation roles, tabs, tree, and contextual menus from backend `NavigationService` (`http://localhost:4004/api/v1/navigation/*`).
6. `server/api/business-units/index.get.ts`: Nitro server route proxying business units from backend `ContactService` (`/api/v1/contacts/business-units`).
7. `pages/properties/index.vue`: Property list grid/table view with occupancy badges, portfolio-scoped filters, search, and PostGIS coordinate status.
8. `pages/properties/[id].vue`: Property detail view featuring unit matrix, lease rollups, financial summary cards, and photo gallery.
9. `pages/billing/index.vue`: *(Scoped child view — WP-04 integration)* Rent roll batch generator, AR aging summary cards, and invoice allocation table.
10. `pages/accounting/trial-balance.vue`: *(Scoped child view — WP-04 integration)* Interactive General Ledger trial balance with debit/credit balance verification.
11. `pages/ai-assistant.vue` & `components/ai/*`: *(Scoped child view — WP-05 integration)* Drag-and-drop OCR bill intake and natural language copilot modals.
12. `tests/stores/navigation.spec.ts` & `tests/pages/properties.spec.ts`: Vitest test suites with `@vue/test-utils`.

---

## 2. Decoupled Dependency Structure & Architecture

```
                                  [wp-01-schema]
                                         │
                                         ▼
                     [wp-03-backend-domain-services]
                     (Core APIs, Business Units, Navigation)
                                         │
                 ┌───────────────────────┴───────────────────────┐
                 │                                               │
                 ▼                                               ▼
   [wp-04-accounting-ledger]                        [wp-06-web-frontend] (PRIMARY)
   (GL, Billing & Invoicing)                         - App Shell (Header, L1/L2/L3 Nav)
                 │                                   - Role Persona Switcher (RBAC)
                 ├───────────────────────┐           - BU Portfolio Hierarchy Context
                 ▼                       │           - Properties & Units Management
      [wp-05-ai-intake-copilot]          │           - Pinia Stores (nav, properties)
      (Multimodal OCR & Copilot)         │                       │
                 │                       │                       │
                 │ (scoped child views)  │ (scoped child views)  │
                 ▼                       ▼                       ▼
            pages/ai-assistant.vue   pages/billing/          Full Nuxt 3 Web UI
            components/ai/*          pages/accounting/
```

### Dependency Decoupling Principles:
1. **Primary Dependency (`wp-03-backend-domain-services`)**:
   - The frontend application shell (`layouts/default.vue`), navigation store (`stores/navigation.ts`), portfolio store (`stores/properties.ts`), and core entity screens (`pages/properties/*`, `pages/tenants/*`) depend **exclusively** on WP-03.
   - Backend APIs required for primary functionality:
     - `GET /api/v1/navigation/roles`: Available role personas.
     - `GET /api/v1/navigation/tabs?role={role}`: 3-tier menu tree.
     - `GET /api/v1/navigation/menus/:tabName`: Level 3 contextual menus and page links.
     - `GET /api/v1/contacts/business-units`: Business unit portfolio hierarchy.
     - `GET /api/v1/properties`: Property listings and occupancy.
2. **Scoped Child Views (`wp-04-accounting-ledger-engine`)**:
   - Billing & Rent Roll (`pages/billing/*`) and GL Trial Balance (`pages/accounting/*`) consume WP-04 accounting endpoints.
   - If WP-04 services are in progress or offline, these individual child views display contextual empty states or fallback fixtures without breaking the primary application shell or property management workflows.
3. **Scoped Child Views (`wp-05-ai-intake-copilot`)**:
   - Multimodal OCR Bill Intake (`components/ai/BillIntakeDropzone.vue`) and Natural Language Copilot (`components/ai/TransactionCopilotModal.vue`) integrate with WP-05 endpoints.
   - These components operate as self-contained modal drawers and standalone utility pages (`pages/ai-assistant.vue`), completely isolated from core CRUD screens.

---

## 3. 3-Tier Dynamic Navigation Architecture (L1, L2, L3)

The legacy application (`code/php/index.php`, `classes/Menu.class.php`, `classes/database/rnt_menus.class.php`) dynamically drove screen routing and navigation permissions through five database tables: `RNT_MENU_TABS`, `RNT_MENU_ROLES`, `RNT_MENUS`, `RNT_MENU_PAGES`, and `RNT_MENU_LINKS`.

The modernized frontend translates this model into a high-performance, typed 3-tier client hierarchy:

```
+----------------------------------------------------------------------------------------------------+
|  LEVEL 1 (L1): Macro Domain Tabs (Top Global Bar)                                                  |
|  [ PROPERTY ]   [ FINANCIALS ]   [ TENANTS ]   [ REPORTS ]   [ ADMIN ]   [ PUBLIC ]                |
+----------------------------------------------------------------------------------------------------+
|  LEVEL 2 (L2): Subtabs (Horizontal Sub-Bar)                                                        |
|  (e.g., under PROPERTY)                                                                            |
|  [ Properties ]   [ Units ]   [ Photos ]   [ Valuations ]   [ Property Expenses ]                  |
+----------------------------------------------------------------------------------------------------+
|  LEVEL 3 (L3): Contextual Side Menu (Collapsible Sidebar)                                          |
|  ├── Overview & Details                                                                            |
|  ├── Unit Matrix & Rent Roll                                                                       |
|  ├── PostGIS Geographic View                                                                       |
|  ├── Lease History                                                                                 |
|  └── Operational Links (Quick Actions)                                                             |
+----------------------------------------------------------------------------------------------------+
```

### 3.1 Level 1 (L1) — Macro Domain Tabs
- Root-level navigation items defined where `parent_tab IS NULL` in `rnt_menu_tabs`.
- Governed by role assignment via `rnt_menu_roles`.
- Displayed in the top navigation bar or main sidebar header.
- Examples:
  - `PROPERTY`: Real estate asset management, unit inventories, photo galleries, valuations.
  - `FINANCIALS`: General ledger, billing, rent roll, accounts payable, accounts receivable.
  - `TENANTS`: Tenant rosters, active leases, lead tracking, Section 8 subsidies.
  - `REPORTS`: Operating statements, rent rolls, aging reports, tax filings.
  - `ADMIN`: User provisioning, role assignments, menu and tab configuration.

### 3.2 Level 2 (L2) — Functional Subtabs
- Secondary functional groupings defined where `parent_tab = :l1_tab_name`.
- Rendered as horizontal pill tabs or secondary sub-navigation directly beneath the header.
- Examples under `PROPERTY`:
  - `PROPERTIES` (`/properties`): Master property list and overview.
  - `UNITS` (`/properties/units`): Individual rentable units, bed/bath configurations.
  - `PHOTOS` (`/properties/photos`): High-resolution property galleries and floor plans.
  - `VALUATION` (`/properties/valuations`): Historical valuations, purchase prices, cap rates.
  - `EXPENSES` (`/properties/expenses`): Direct property-level operating expenses.
- Examples under `FINANCIALS`:
  - `RECEIVABLES` (`/billing`): Monthly rent charges, aging buckets, open balances.
  - `PAYMENTS` (`/billing/payments`): Tenant collections, checks, Zelle receipts.
  - `PAYABLES` (`/accounting/payables`): Contractor invoices, vendor disbursements.
  - `LEDGER` (`/accounting/ledger`): Double-entry journal entries.
  - `TRIAL_BALANCE` (`/accounting/trial-balance`): Debit/credit mathematical parity verification.

### 3.3 Level 3 (L3) — Contextual Side Menus & Property Switching Sidebar

#### 3.3.1 Legacy PHP Menu Analysis (`code/php/classes/Menu3.class.php`, `left.tpl`, `header_units.tpl`)
In the original Visulate PHP application, navigation on property pages (`property_details.php`, `property_estimates.php`, `property_finance.php`, `property_expence.php`, `property_summary.php`) and tenancy pages (`tenant_tenants.php`, `tenant_agreements.php`, `tenant_actions.php`) featured a distinctive left-hand sidebar rendered via `left.tpl` (and `header_units.tpl`):
1. **Dynamic Portfolio Property List**: Instantiated via `Menu3.class.php`, which queried all active properties for the user's business units:
   ```sql
   SELECT bu.BUSINESS_NAME, p.ADDRESS1, p.PROPERTY_ID
   FROM   RNT_PROPERTIES p, RNT_BUSINESS_UNITS_V bu
   WHERE  p.BUSINESS_ID = bu.BUSINESS_ID
     AND  PARENT_BUSINESS_ID != 0
     AND  NVL(p.STATUS, 'PURCHASED') != 'REJECTED'
   ORDER  BY bu.BUSINESS_NAME, p.NAME, p.ADDRESS1;
   ```
2. **Business Unit Grouping & Collapsible Sections**: Properties were grouped under their parent business unit title (`<h2 class="title">{$key}</h2>`).
3. **Contextual Property Switching**: Clicking any property in the left sidebar switched the active property context (`?prop_id=...`) while keeping the user on the currently viewed screen (e.g. staying on `property_estimates.php` or `property_details.php` for the newly selected property).
4. **Active State Highlight**: The active property was marked with `class="active"`.
5. **Unit Matrix Drilldown (`header_units.tpl`)**: On tenant agreement and action pages, the active property expanded to list individual units (`&UNIT_ID=...`), allowing seamless sub-asset switching.

#### 3.3.2 Modern Nuxt 3 Left Menu Architecture
The modernized application shell (`packages/web/layouts/default.vue`) implements full parity with this legacy behavior while providing modern responsive interactivity:
1. **Context-Aware Property Sidebar**: When browsing `/properties`, `/properties/:id`, or related tenancy routes, the left sidebar automatically activates and populates with properties from the active portfolio hierarchy (`propertiesStore.sidebarPropertiesGrouped`).
2. **One-Click Property Switching**: Selecting any property immediately updates `propertiesStore.selectedPropertyId` and navigates directly to `/properties/:id`, keeping the user in the property workflow without having to navigate back to the global directory table.
3. **Instant Filter / Search**: A quick-search filter input is embedded directly at the top of the sidebar, enabling instant client-side filtering by property address or name for large multi-property portfolios.
4. **Hierarchical Business Unit Grouping**: Matches legacy `Menu3.class.php` by grouping properties under their operating entity names (with unit counts and occupancy indicators).
5. **Direct Directory Access**: An "All Properties Directory" anchor is permanently pinned to the top of the sidebar for instant return to the master portfolio grid.
6. **Unified Dual-Mode Sidebar**: When on pages governed by database-driven menus (`rnt_menus` / `rnt_menu_pages` / `rnt_menu_links`), the sidebar renders contextual action links and reports; when in property workflows, it renders the property switcher.
7. **Responsive & Collapsible**: Users can collapse the sidebar to an unobtrusive icon rail (`isL3Collapsed = true`) to maximize workspace real estate. Mobile devices feature an integrated property switcher in the top drawer (`isMobileNavOpen`).

### 3.3.1 Responsive Design & Mobile Menu Elimination
In legacy Visulate PHP, separate menu hierarchies existed for desktop (`parent_tab = 'pc'`) and mobile (`parent_tab = 'mobi'`), dispatched via browser user-agent sniffing (`$rnt_menu->getConfigMenuMobi()`). With modern responsive design (Tailwind CSS breakpoints, flexible grid, and adaptive navigation drawer in `layouts/default.vue`), mobile-specific menu duplication is obsolete:
- All legacy `mobi` tabs and submenus are filtered out across migration, backend APIs, and client stores.
- Root tabs previously parented to `'pc'` are unnested to true Level 1 tabs (`parent_tab = NULL`), eliminating redundant container nodes.

### 3.3.2 Legacy .php Script Route Normalization (Zero-404 Guarantee)
All 46 legacy PHP entrypoint script references (`property_details.php`, `tenant_tenants.php`, `payment_receiveable.php`, etc.) are mapped to clean Nuxt 3 routes via `resolveModernRoute()`:
- `property_details.php` -> `/properties` (or `/properties/:id` when `PROP_ID` parameter is present)
- `payment_receiveable.php` -> `/billing`
- `payment_ledger.php` -> `/accounting/trial-balance`
- `property_home_summary.php` -> `/business/summary`
- Any non-explicitly scaffolded child routes are resolved dynamically by `pages/[...slug].vue` to render responsive workspace views, preventing 404 errors.

### 3.4 Pinia Navigation Store (`packages/web/stores/navigation.ts`)
```typescript
import { defineStore } from 'pinia'

export interface UserRole {
  roleId: number
  roleName: string
  description?: string | null
}

export interface MenuTab {
  tabName: string
  tabTitle: string
  parentTab: string | null
  displaySeq: number
  tabHref: string | null
  roles?: string[]
  subtabs?: MenuTab[]
}

export interface MenuPageSummary {
  tabName: string
  menuName: string
  pageName: string
  subPage: string
  pageTitle: string
  displaySeq: number
}

export interface MenuSection {
  tabName: string
  menuName: string
  parentTab: string | null
  menuTitle: string
  displaySeq: number
  pages: MenuPageSummary[]
  links: { linkTitle: string; linkUrl: string; displaySeq: number }[]
}

export const useNavigationStore = defineStore('navigation', {
  state: () => ({
    activeRole: 'MANAGER' as string,
    availableRoles: [] as UserRole[],
    tabs: [] as MenuTab[],
    activeL1TabName: 'PROPERTY' as string,
    activeL2TabName: 'PROPERTIES' as string,
    contextualMenus: [] as MenuSection[],
    isLoadingRoles: false,
    isLoadingNavigation: false,
    isLoadingMenus: false,
    error: null as string | null,
  }),

  getters: {
    // Level 1: Root tabs where parentTab is null
    rootTabs(state): MenuTab[] {
      return state.tabs.filter(t => !t.parentTab)
    },

    // Level 2: Subtabs belonging to currently selected L1 tab
    activeSubtabs(state): MenuTab[] {
      const parent = state.tabs.find(t => t.tabName === state.activeL1TabName)
      if (parent && parent.subtabs && parent.subtabs.length > 0) {
        return parent.subtabs
      }
      return state.tabs.filter(t => t.parentTab === state.activeL1TabName)
    },

    currentRoleDescription(state): string {
      const found = state.availableRoles.find(r => r.roleName.toUpperCase() === state.activeRole.toUpperCase())
      return found?.description || 'Active operational persona'
    },
  },

  actions: {
    async setRole(roleName: string) {
      this.activeRole = roleName.toUpperCase()
      await this.fetchNavigationForActiveRole()
    },

    setActiveL1Tab(tabName: string) {
      this.activeL1TabName = tabName
      const subtabs = this.activeSubtabs
      if (subtabs.length > 0) {
        this.setActiveL2Tab(subtabs[0].tabName)
      } else {
        this.activeL2TabName = ''
        this.contextualMenus = []
      }
    },

    async setActiveL2Tab(tabName: string) {
      this.activeL2TabName = tabName
      await this.fetchContextualMenus(tabName)
    },

    async fetchRoles() {
      this.isLoadingRoles = true
      try {
        const data = await $fetch<UserRole[]>('/api/v1/navigation/roles')
        this.availableRoles = data || []
      } catch (err: any) {
        console.error('[stores/navigation] Failed to fetch roles:', err)
        this.availableRoles = [
          { roleId: 1, roleName: 'ADMIN', description: 'System Administrator' },
          { roleId: 2, roleName: 'MANAGER', description: 'Property Manager' },
          { roleId: 3, roleName: 'OWNER', description: 'Property Owner' },
          { roleId: 4, roleName: 'MANAGER_OWNER', description: 'Owner Manager' },
          { roleId: 5, roleName: 'BUSINESS_OWNER', description: 'Business Owner' },
          { roleId: 6, roleName: 'BOOKKEEPING', description: 'Bookkeeper' },
          { roleId: 7, roleName: 'BUYER', description: 'Acquisition Specialist' },
        ]
      } finally {
        this.isLoadingRoles = false
      }
    },

    async fetchNavigationForActiveRole() {
      this.isLoadingNavigation = true
      try {
        const data = await $fetch<MenuTab[]>(`/api/v1/navigation/tabs?role=${this.activeRole}`)
        this.tabs = data || []
        if (this.rootTabs.length > 0 && !this.rootTabs.some(t => t.tabName === this.activeL1TabName)) {
          this.setActiveL1Tab(this.rootTabs[0].tabName)
        }
      } catch (err: any) {
        console.error('[stores/navigation] Failed to fetch navigation:', err)
      } finally {
        this.isLoadingNavigation = false
      }
    },

    async fetchContextualMenus(tabName: string) {
      this.isLoadingMenus = true
      try {
        const data = await $fetch<MenuSection[]>(`/api/v1/navigation/menus/${tabName}`)
        this.contextualMenus = data || []
      } catch (err: any) {
        console.error('[stores/navigation] Failed to fetch contextual menus:', err)
        this.contextualMenus = []
      } finally {
        this.isLoadingMenus = false
      }
    },
  },
})
```

---

## 4. Role Persona Switching (RBAC)

The system supports 7 distinct operational role personas mapped directly from `rnt_user_roles`:

| Role Persona | Target Users & Persona Profile | Permitted Navigation & Workflows |
| :--- | :--- | :--- |
| **`ADMIN`** | System administrators, DevOps, IT managers | User provisioning (`rnt_users`), role assignments (`rnt_user_assignments`), business unit management, navigation tab/menu editor (`rnt_menu_*`), system audit logs. |
| **`MANAGER`** | Active property managers, on-site leasing agents | Properties, unit inventory, tenant roster, active leases, notice logging, rent roll review, payment collection logging. |
| **`OWNER`** | Passive property owners, real estate investors | Owned properties only, financial distribution statements, income/expense reports, property valuation history (read-mostly). |
| **`MANAGER_OWNER`**| Owner-operators managing their own portfolio | Full property management + owner distribution statements and equity accounting. |
| **`BUSINESS_OWNER`**| Managing partners, holding entity executives | Multi-business unit consolidations, executive roll-ups, corporate entity structures, high-level P&L summaries. |
| **`BOOKKEEPING`** | Certified accountants, bookkeepers, billing clerks | Chart of accounts (`rnt_accounts`), General Ledger journals, trial balance verification, AP invoice approvals, bank reconciliations. |
| **`BUYER`** | Acquisition specialists, underwriters | Prospective property analysis, valuation records (`rnt_property_value`), cap rate modeling, county MLS feeds. |

### Persona Switcher Behavior:
1. Located in the global top header (`layouts/default.vue`).
2. Toggling the dropdown immediately updates `navStore.setRole(newRole)`.
3. The client fetches the role-tailored navigation tree from `/api/v1/navigation/tabs?role={newRole}`.
4. L1 and L2 tabs dynamically update without full-page reloads.
5. If the user is currently on a page unauthorized for the new role (e.g. `BOOKKEEPING` viewing admin menus), the app automatically navigates to the first authorized default route.

---

## 5. Business Unit Context & Portfolio Hierarchy

The database model implements a strict self-referencing adjacency list in `rnt_business_units`:
```sql
CREATE TABLE rnt_business_units (
    business_id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    parent_business_id BIGINT REFERENCES rnt_business_units(business_id) ON DELETE SET NULL,
    business_name VARCHAR(128) NOT NULL,
    active_yn VARCHAR(1) NOT NULL DEFAULT 'Y' CHECK (active_yn IN ('Y', 'N')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
```

### 5.1 Hierarchical Portfolio Tree
- Root entities (`parent_business_id IS NULL`) represent master holding companies (e.g., *Ring Properties*, *Holding Corp*).
- Child entities (`parent_business_id = :parent_id`) represent individual operational entities, LLCs, or localized portfolios (e.g., *Ring - Westside Rentals*, *Ring - Commercial*).
- Sentinel value `0` from legacy Oracle is filtered or resolved to `NULL`.

### 5.2 Global Portfolio Selector (`layouts/default.vue`)
- Positioned in the global application header next to the Visulate logo.
- Provides a clean dropdown categorized by holding company and subsidiary units.
- Powered by `stores/properties.ts`:
  ```typescript
  // stores/properties.ts
  export interface BusinessUnit {
    id: number
    name: string
    code: string
    parentBusinessId?: number | null
    propertyCount?: number
  }

  export const usePropertiesStore = defineStore('properties', {
    state: () => ({
      selectedBusinessUnitId: null as number | null,
      businessUnits: [] as BusinessUnit[],
      properties: [] as PropertySummary[],
      isLoading: false,
    }),
    getters: {
      filteredProperties(state): PropertySummary[] {
        if (!state.selectedBusinessUnitId) return state.properties
        return state.properties.filter(p => p.businessUnitId === state.selectedBusinessUnitId)
      },
      selectedBusinessUnit(state): BusinessUnit | undefined {
        return state.businessUnits.find(bu => bu.id === state.selectedBusinessUnitId)
      },
    },
    actions: {
      setBusinessUnit(id: number | null) {
        this.selectedBusinessUnitId = id
        // Reactively triggers refetch/filter across active views
      },
      async fetchBusinessUnits() {
        const data = await $fetch<BusinessUnit[]>('/api/business-units')
        this.businessUnits = data || []
        if (this.businessUnits.length > 0 && !this.selectedBusinessUnitId) {
          this.selectedBusinessUnitId = this.businessUnits[0].id
        }
      },
    },
  })
  ```

---

## 6. Complete Layout & Component Implementation

### 6.1 Unified Application Shell (`packages/web/layouts/default.vue`)
```vue
<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRoute } from '#imports'
import { usePropertiesStore } from '@/stores/properties'
import { useCopilotStore } from '@/stores/copilot'
import { useNavigationStore } from '@/stores/navigation'
import TransactionCopilotModal from '@/components/ai/TransactionCopilotModal.vue'
import {
  Sparkles,
  Menu,
  X,
  ChevronDown,
  User,
  Building2,
  FolderTree,
} from 'lucide-vue-next'

const route = useRoute()
const propertiesStore = usePropertiesStore()
const copilotStore = useCopilotStore()
const navStore = useNavigationStore()

const isMobileNavOpen = ref(false)

onMounted(async () => {
  if (propertiesStore.businessUnits.length === 0) {
    await propertiesStore.fetchBusinessUnits()
  }
  await navStore.fetchRoles()
  await navStore.fetchNavigationForActiveRole()
})
</script>

<template>
  <div class="min-h-screen flex flex-col bg-slate-50 font-sans">
    <!-- Top Global Header -->
    <header class="sticky top-0 z-40 flex h-16 w-full items-center justify-between border-b border-slate-200 bg-white px-4 md:px-8 shadow-xs">
      <div class="flex items-center space-x-4">
        <!-- Mobile Nav Toggle -->
        <button
          type="button"
          class="inline-flex md:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-lg"
          @click="isMobileNavOpen = !isMobileNavOpen"
        >
          <Menu v-if="!isMobileNavOpen" class="h-6 w-6" />
          <X v-else class="h-6 w-6" />
        </button>

        <!-- Brand Identity -->
        <NuxtLink to="/" class="flex items-center space-x-2">
          <div class="h-8 w-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white font-bold text-lg shadow-sm">
            V
          </div>
          <span class="font-bold text-lg tracking-tight text-slate-900 hidden sm:inline">
            Visulate <span class="text-indigo-600 font-medium text-sm">Property Management</span>
          </span>
        </NuxtLink>

        <!-- Business Unit Portfolio Selector (Adjacency List Hierarchy) -->
        <div class="relative ml-4 pl-4 border-l border-slate-200 hidden md:flex items-center space-x-2">
          <FolderTree class="h-4 w-4 text-slate-400" />
          <span class="text-xs text-slate-500 font-medium uppercase">Portfolio:</span>
          <select
            :value="propertiesStore.selectedBusinessUnitId ?? ''"
            @change="(e: any) => propertiesStore.setBusinessUnit(e.target.value ? Number(e.target.value) : null)"
            class="text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border-0 rounded-md py-1.5 px-2.5 focus:ring-2 focus:ring-indigo-500 cursor-pointer"
          >
            <option value="" disabled>-- Select a Portfolio --</option>
            <option
              v-for="bu in propertiesStore.businessUnits"
              :key="bu.id"
              :value="bu.id"
            >
              {{ bu.name }}
            </option>
          </select>
        </div>
      </div>

      <!-- Right Header Actions: Copilot, RBAC Role Persona & Profile -->
      <div class="flex items-center space-x-3">
        <!-- AI Transaction Copilot Quick Launch -->
        <button
          type="button"
          @click="copilotStore.openModal()"
          class="inline-flex items-center space-x-1.5 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 transition shadow-xs border border-indigo-200 cursor-pointer"
        >
          <Sparkles class="h-3.5 w-3.5 text-indigo-600" />
          <span class="hidden sm:inline">Transaction Copilot</span>
        </button>

        <!-- Role Persona Switcher (RBAC) -->
        <div class="flex items-center space-x-1.5 bg-slate-100 rounded-lg py-1 px-2.5 border border-slate-200">
          <span class="text-[10px] font-bold text-slate-500 uppercase">Persona:</span>
          <select
            :value="navStore.activeRole"
            @change="(e: any) => navStore.setRole(e.target.value)"
            class="text-xs font-semibold text-indigo-700 bg-transparent border-0 focus:ring-0 cursor-pointer p-0"
          >
            <option v-for="r in navStore.availableRoles" :key="r.roleId" :value="r.roleName">
              {{ r.roleName }}
            </option>
          </select>
        </div>

        <!-- User Profile Pill -->
        <div class="flex items-center space-x-2 text-sm text-slate-700 bg-slate-100 py-1 px-2.5 rounded-full">
          <User class="h-4 w-4 text-slate-500" />
          <span class="text-xs font-medium hidden md:inline">Property Admin</span>
        </div>
      </div>
    </header>

    <!-- LEVEL 1 (L1) TABS BAR -->
    <nav class="bg-indigo-900 text-white px-4 md:px-8 flex items-center space-x-1 overflow-x-auto shadow-sm">
      <button
        v-for="tab in navStore.rootTabs"
        :key="tab.tabName"
        type="button"
        @click="navStore.setActiveL1Tab(tab.tabName)"
        :class="[
          'px-4 py-2.5 text-xs font-semibold uppercase tracking-wider transition-colors border-b-2 whitespace-nowrap',
          navStore.activeL1TabName === tab.tabName
            ? 'border-white text-white bg-indigo-800/60'
            : 'border-transparent text-indigo-200 hover:text-white hover:bg-indigo-800/30'
        ]"
      >
        {{ tab.tabTitle }}
      </button>
    </nav>

    <!-- LEVEL 2 (L2) SUBTABS BAR -->
    <nav v-if="navStore.activeSubtabs.length > 0" class="bg-white border-b border-slate-200 px-4 md:px-8 flex items-center space-x-2 overflow-x-auto">
      <button
        v-for="sub in navStore.activeSubtabs"
        :key="sub.tabName"
        type="button"
        @click="navStore.setActiveL2Tab(sub.tabName)"
        :class="[
          'px-3.5 py-2 text-xs font-medium transition-colors border-b-2 whitespace-nowrap',
          navStore.activeL2TabName === sub.tabName
            ? 'border-indigo-600 text-indigo-600 font-semibold'
            : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
        ]"
      >
        {{ sub.tabTitle }}
      </button>
    </nav>

    <!-- Main Workspace Container -->
    <div class="flex-1 flex">
      <!-- LEVEL 3 (L3) CONTEXTUAL SIDEBAR (Shown when contextual menus exist) -->
      <aside
        v-if="navStore.contextualMenus.length > 0"
        class="hidden lg:flex flex-col w-60 border-r border-slate-200 bg-white p-4 space-y-4"
      >
        <div v-for="menu in navStore.contextualMenus" :key="menu.menuName" class="space-y-1">
          <div class="text-[11px] font-bold text-slate-400 uppercase tracking-wider px-2">
            {{ menu.menuTitle }}
          </div>
          <div class="space-y-0.5">
            <button
              v-for="page in menu.pages"
              :key="page.pageName"
              type="button"
              class="w-full text-left rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors"
            >
              {{ page.pageTitle }}
            </button>
            <a
              v-for="link in menu.links"
              :key="link.linkTitle"
              :href="link.linkUrl"
              target="_blank"
              class="block w-full text-left rounded-md px-2.5 py-1.5 text-xs font-medium text-indigo-600 hover:bg-indigo-50 transition-colors"
            >
              {{ link.linkTitle }} ↗
            </a>
          </div>
        </div>
      </aside>

      <!-- Main Content Stage -->
      <main class="flex-1 p-6 md:p-8 max-w-7xl mx-auto w-full">
        <slot />
      </main>
    </div>

    <!-- AI Transaction Copilot Modal -->
    <TransactionCopilotModal />
  </div>
</template>
```

---

## 7. Core Property & Tenancy Screens (WP-03 Primary Dependency)

### 7.1 Property Portfolio View (`packages/web/pages/properties/index.vue`)
```vue
<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { usePropertiesStore } from '@/stores/properties'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Building2, Search, MapPin, Layers } from 'lucide-vue-next'

const propertiesStore = usePropertiesStore()
const searchQuery = ref('')
const isMapView = ref(false)

onMounted(async () => {
  if (propertiesStore.properties.length === 0) {
    await propertiesStore.fetchProperties()
  }
})

const filteredProperties = computed(() => {
  let list = propertiesStore.filteredProperties
  if (searchQuery.value.trim()) {
    const q = searchQuery.value.toLowerCase().trim()
    list = list.filter(p =>
      p.propertyName.toLowerCase().includes(q) ||
      p.address.toLowerCase().includes(q)
    )
  }
  return list
})
</script>

<template>
  <div class="space-y-6">
    <!-- Header with Stats -->
    <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-slate-900">Properties</h1>
        <p class="text-sm text-slate-500">
          Showing assets for <span class="font-semibold text-indigo-600">{{ propertiesStore.selectedBusinessUnit?.name || 'All Portfolios' }}</span>
        </p>
      </div>
      <div class="flex items-center space-x-2">
        <Button variant="outline" size="sm" @click="isMapView = !isMapView">
          <Layers class="mr-1.5 h-4 w-4" />
          {{ isMapView ? 'List View' : 'Map View' }}
        </Button>
        <Button to="/properties/new" size="sm">Add Property</Button>
      </div>
    </div>

    <!-- Quick Stats Cards -->
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <Card>
        <CardContent class="p-4">
          <div class="text-xs font-semibold text-slate-400 uppercase">Portfolio Assets</div>
          <div class="text-2xl font-bold text-slate-900 mt-1">{{ filteredProperties.length }}</div>
        </CardContent>
      </Card>
      <Card>
        <CardContent class="p-4">
          <div class="text-xs font-semibold text-slate-400 uppercase">Average Occupancy</div>
          <div class="text-2xl font-bold text-emerald-600 mt-1">{{ propertiesStore.totalOccupancyRate }}%</div>
        </CardContent>
      </Card>
      <Card>
        <CardContent class="p-4">
          <div class="text-xs font-semibold text-slate-400 uppercase">Monthly Gross Rent</div>
          <div class="text-2xl font-bold text-slate-900 mt-1">${{ propertiesStore.totalGrossRent.toLocaleString() }}</div>
        </CardContent>
      </Card>
    </div>

    <!-- Filter Bar -->
    <div class="flex items-center space-x-2">
      <div class="relative flex-1 max-w-sm">
        <Search class="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <Input v-model="searchQuery" placeholder="Filter by property name or address..." class="pl-9 text-sm" />
      </div>
    </div>

    <!-- Properties Grid -->
    <div v-if="filteredProperties.length === 0" class="text-center py-12 text-slate-500 bg-white rounded-xl border border-slate-200">
      <Building2 class="mx-auto h-10 w-10 text-slate-300 mb-2" />
      <p class="font-medium">No properties found in this portfolio.</p>
    </div>

    <div v-else class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      <Card v-for="prop in filteredProperties" :key="prop.propertyId" class="hover:shadow-md transition-shadow">
        <CardHeader class="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle class="text-base font-semibold truncate">{{ prop.propertyName }}</CardTitle>
          <Badge :variant="prop.occupancyRate >= 90 ? 'default' : 'secondary'">
            {{ prop.occupancyRate }}% Occupied
          </Badge>
        </CardHeader>
        <CardContent>
          <div class="flex items-center text-sm text-slate-500 mb-4">
            <MapPin class="mr-1 h-3.5 w-3.5 text-slate-400 shrink-0" />
            <span class="truncate">{{ prop.address }}</span>
          </div>
          <div class="grid grid-cols-2 gap-2 text-sm border-t border-slate-100 pt-3">
            <div>
              <span class="text-slate-500">Units:</span>
              <span class="font-medium ml-1 text-slate-800">{{ prop.occupiedUnits }} / {{ prop.unitCount }}</span>
            </div>
            <div class="text-right">
              <span class="text-slate-500">Gross Rent:</span>
              <span class="font-medium ml-1 font-mono text-slate-800">${{ prop.monthlyGrossRent.toLocaleString() }}</span>
            </div>
          </div>
          <NuxtLink :to="`/properties/${prop.propertyId}`" class="mt-4 block">
            <Button variant="outline" class="w-full text-xs">View Units & Leases</Button>
          </NuxtLink>
        </CardContent>
      </Card>
    </div>
  </div>
</template>
```

---

## 8. Scoped Child Views (WP-04 & WP-05 Non-Blocking Integration)

### 8.1 Billing & Rent Roll Hub (`pages/billing/index.vue` — WP-04 Dependency)
- **Rent Roll Generation**: Interactive modal triggering `POST /api/billing/generate-rent-roll` with period selector.
- **AR Aging Metrics**: Metric cards displaying Current, 1–30 Days, 31–60 Days, and 90+ Days delinquent balances.
- **Graceful Offline Handling**: When WP-04 backend services are unreachable, displays an informative non-blocking banner while allowing navigation across property views.

### 8.2 General Ledger Trial Balance (`pages/accounting/trial-balance.vue` — WP-04 Dependency)
- Real-time verification of mathematical debit == credit balance across all accounts (`rnt_ledger_entries`).
- Shows balance status banner (green `✓ Books in Balance` or red `⚠ Discrepancy Detected`).
- Period month picker filtering balance calculation.

### 8.3 AI Intake & Transaction Copilot (`components/ai/*` — WP-05 Dependency)
- **`TransactionCopilotModal.vue`**: Natural language parser converting free-form inputs (e.g. *"Daryl Terrace paid rent on the 23rd"*) into structured payment confirmations.
- **`BillIntakeDropzone.vue`**: Drag-and-drop OCR bill intake parsing contractor invoices into structured AP draft records.

---

## 9. Acceptance Criteria & Automated Verification Commands

1. **Nuxt 3 Production Build**:
   Compiles cleanly with zero Vue SFC compilation or TypeScript errors:
   ```bash
   npm --prefix packages/web run build
   ```
2. **Type Check**:
   ```bash
   npx nuxi typecheck packages/web
   ```
3. **3-Tier Dynamic Navigation Parity**:
   - Level 1 root tabs filter dynamically by active role (`/api/v1/navigation/tabs?role=...`).
   - Level 2 subtabs render correctly under each active L1 tab.
   - Level 3 contextual side menus load dynamically for selected subtabs without page refreshes.
4. **Role Persona Switching (RBAC)**:
   - Toggling the header persona selector updates navigation visibility instantaneously.
   - Unauthorized routes gracefully redirect to the default view for the selected persona.
5. **Portfolio Hierarchy Context**:
   - Selecting a holding entity or child business unit scopes properties and occupancy metrics accurately across all views.
6. **Automated Unit & Component Tests**:
   ```bash
   npm --prefix packages/web test
   ```
