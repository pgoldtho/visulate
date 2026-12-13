<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, navigateTo } from '#imports'
import { usePropertiesStore } from '@/stores/properties'
import { useCopilotStore } from '@/stores/copilot'
import { useNavigationStore, type MenuTab, type MenuSection, type MenuPageSummary } from '@/stores/navigation'
import { resolveModernRoute } from '@/utils/route-mapper'
import TransactionCopilotModal from '@/components/ai/TransactionCopilotModal.vue'
import {
  Sparkles,
  Menu,
  X,
  ChevronRight,
  ChevronLeft,
  User,
  FolderTree,
  ExternalLink,
  Building2,
  Search,
} from 'lucide-vue-next'
import type { PropertySummary } from '@/stores/properties'

const route = useRoute()
const propertiesStore = usePropertiesStore()
const copilotStore = useCopilotStore()
const navStore = useNavigationStore()

const isMobileNavOpen = ref(false)
const isL3Collapsed = ref(false)
const sidebarPropertySearch = ref('')

const isPropertyContext = computed(() => {
  const p = route.path.toLowerCase()
  const l1 = navStore.activeL1TabName.toLowerCase()
  return p.startsWith('/properties') || l1 === 'property' || l1 === 'tenant'
})

const hasSidebarProperties = computed(() => propertiesStore.sidebarProperties.length > 0)
const hasContextualMenus = computed(() => navStore.contextualMenus.length > 0)
const showSidebar = computed(() => (isPropertyContext.value && hasSidebarProperties.value) || hasContextualMenus.value)

const filteredGroupedProperties = computed(() => {
  const groups = propertiesStore.sidebarPropertiesGrouped
  const q = sidebarPropertySearch.value.trim().toLowerCase()
  if (!q) return groups

  return groups.map(g => ({
    ...g,
    properties: g.properties.filter(p =>
      p.propertyName.toLowerCase().includes(q) ||
      p.address.toLowerCase().includes(q)
    ),
  })).filter(g => g.properties.length > 0)
})

function handlePropertySelect(prop: PropertySummary) {
  propertiesStore.setSelectedPropertyId(prop.propertyId)
  navigateTo(`/properties/${prop.propertyId}`)
}

// Organize business units with parent-child hierarchy indentation
const hierarchicalBusinessUnits = computed(() => {
  const units = propertiesStore.businessUnits
  if (!units || units.length === 0) return []

  const roots = units.filter(u => !u.parentBusinessId)
  const childrenMap = new Map<number, typeof units>()
  units.forEach(u => {
    if (u.parentBusinessId) {
      const list = childrenMap.get(u.parentBusinessId) || []
      list.push(u)
      childrenMap.set(u.parentBusinessId, list)
    }
  })

  const result: Array<{ id: number; name: string; isChild: boolean }> = []
  roots.forEach(root => {
    result.push({ id: root.id, name: root.name, isChild: false })
    const children = childrenMap.get(root.id) || []
    children.forEach(child => {
      result.push({ id: child.id, name: `  ↳ ${child.name}`, isChild: true })
    })
  })

  // Add any orphaned children whose parents might not be loaded
  const addedIds = new Set(result.map(r => r.id))
  units.forEach(u => {
    if (!addedIds.has(u.id)) {
      result.push({ id: u.id, name: u.parentBusinessId ? `  ↳ ${u.name}` : u.name, isChild: !!u.parentBusinessId })
    }
  })

  return result
})

function syncActiveTabWithRoute() {
  const path = route.path

  // 1. Try matching against Level 1 root tabs
  for (const tab of navStore.rootTabs) {
    const href = resolveModernRoute(tab.tabHref)
    if (href !== '#' && (path === href || (href !== '/' && path.startsWith(href)))) {
      if (navStore.activeL1TabName.toLowerCase() !== tab.tabName.toLowerCase()) {
        navStore.setActiveL1Tab(tab.tabName)
      }
      return
    }
  }

  // 2. Try matching against Level 2 subtabs
  for (const tab of navStore.tabs) {
    const href = resolveModernRoute(tab.tabHref)
    if (href !== '#' && (path === href || (href !== '/' && path.startsWith(href)))) {
      if (tab.parentTab) {
        if (navStore.activeL1TabName.toLowerCase() !== tab.parentTab.toLowerCase()) {
          navStore.setActiveL1Tab(tab.parentTab)
        }
        navStore.setActiveL2Tab(tab.tabName)
        return
      }
    }
  }

  // 3. Fallback matching for well-known prefixes
  if (path.startsWith('/properties')) {
    const propTab = navStore.rootTabs.find(t => t.tabName.toLowerCase() === 'property')
    if (propTab && navStore.activeL1TabName.toLowerCase() !== 'property') {
      navStore.setActiveL1Tab(propTab.tabName)
    }
  } else if (path.startsWith('/billing') || path.startsWith('/accounting') || path.startsWith('/financials')) {
    const finTab = navStore.rootTabs.find(t => t.tabName.toLowerCase() === 'financials' || t.tabName.toLowerCase() === 'payment')
    if (finTab && navStore.activeL1TabName.toLowerCase() !== finTab.tabName.toLowerCase()) {
      navStore.setActiveL1Tab(finTab.tabName)
    }
  } else if (path.startsWith('/ai-assistant')) {
    const aiTab = navStore.rootTabs.find(t => t.tabName.toLowerCase() === 'ai_copilot')
    if (aiTab && navStore.activeL1TabName.toLowerCase() !== 'ai_copilot') {
      navStore.setActiveL1Tab(aiTab.tabName)
    }
  }
}

onMounted(async () => {
  if (propertiesStore.businessUnits.length === 0) {
    await propertiesStore.fetchBusinessUnits()
  } else if (propertiesStore.selectedBusinessUnitId && propertiesStore.properties.length === 0) {
    await propertiesStore.fetchProperties(propertiesStore.selectedBusinessUnitId)
  }
  await navStore.fetchRoles()
  await navStore.fetchNavigationForActiveRole()
  syncActiveTabWithRoute()
})

watch(() => route.path, () => {
  syncActiveTabWithRoute()
})

function handleL1Click(tab: MenuTab) {
  navStore.setActiveL1Tab(tab.tabName)
  const targetHref = resolveModernRoute(tab.tabHref)
  if (targetHref && targetHref !== '#') {
    navigateTo(targetHref)
  } else {
    const subtabs = navStore.activeSubtabs
    if (subtabs.length > 0) {
      const subHref = resolveModernRoute(subtabs[0].tabHref)
      if (subHref && subHref !== '#') {
        navigateTo(subHref)
      }
    }
  }
}

function handleL2Click(sub: MenuTab) {
  navStore.setActiveL2Tab(sub.tabName)
  const targetHref = resolveModernRoute(sub.tabHref)
  if (targetHref && targetHref !== '#') {
    navigateTo(targetHref)
  }
}

function handlePageClick(menu: MenuSection, page: MenuPageSummary) {
  const target = resolveModernRoute(page.pageName.endsWith('.php') ? page.pageName : `/${menu.tabName}/${menu.menuName}/${page.pageName}`)
  navigateTo(target)
}

async function handleRoleChange(roleName: string) {
  await navStore.setRole(roleName)
}

async function handleBusinessUnitChange(id: number | null) {
  propertiesStore.setBusinessUnit(id)
  if (id !== null) {
    await propertiesStore.fetchProperties(id)
  }
}
</script>

<template>
  <div class="min-h-screen flex flex-col bg-slate-50 font-sans">
    <!-- Top Global Header -->
    <header class="sticky top-0 z-40 flex h-16 w-full items-center justify-between border-b border-slate-200 bg-white px-4 md:px-8 shadow-xs">
      <div class="flex items-center space-x-4">
        <!-- Mobile Nav Toggle -->
        <button
          type="button"
          class="inline-flex md:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
          @click="isMobileNavOpen = !isMobileNavOpen"
          aria-label="Toggle Navigation"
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
          <FolderTree class="h-4 w-4 text-slate-400 shrink-0" />
          <span class="text-xs text-slate-500 font-medium uppercase tracking-wider">Portfolio:</span>
          <select
            :value="propertiesStore.selectedBusinessUnitId ?? ''"
            @change="(e: any) => handleBusinessUnitChange(e.target.value ? Number(e.target.value) : null)"
            class="text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border-0 rounded-md py-1.5 px-2.5 focus:ring-2 focus:ring-indigo-500 cursor-pointer max-w-[240px] truncate"
          >
            <option value="" disabled>-- Select a Portfolio --</option>
            <option
              v-for="bu in hierarchicalBusinessUnits"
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
          <Sparkles class="h-3.5 w-3.5 text-indigo-600 shrink-0" />
          <span class="hidden sm:inline">Transaction Copilot</span>
        </button>

        <!-- Role Persona Switcher (RBAC) -->
        <div class="flex items-center space-x-1.5 bg-slate-100 rounded-lg py-1 px-2.5 border border-slate-200">
          <span class="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Persona:</span>
          <select
            :value="navStore.activeRole"
            @change="(e: any) => handleRoleChange(e.target.value)"
            class="text-xs font-semibold text-indigo-700 bg-transparent border-0 focus:ring-0 cursor-pointer p-0"
            title="Switch operational role persona"
          >
            <option v-for="r in navStore.availableRoles" :key="r.roleId" :value="r.roleName">
              {{ r.roleName }}
            </option>
          </select>
        </div>

        <!-- User Profile Pill -->
        <div class="flex items-center space-x-2 text-sm text-slate-700 bg-slate-100 py-1 px-2.5 rounded-full">
          <User class="h-4 w-4 text-slate-500 shrink-0" />
          <span class="text-xs font-medium hidden md:inline">{{ navStore.activeRole }}</span>
        </div>
      </div>
    </header>

    <!-- LEVEL 1 (L1) MACRO DOMAIN TABS BAR -->
    <nav class="bg-indigo-900 text-white px-4 md:px-8 flex items-center space-x-1 overflow-x-auto shadow-sm">
      <button
        v-for="tab in navStore.rootTabs"
        :key="tab.tabName"
        type="button"
        @click="handleL1Click(tab)"
        :class="[
          'px-4 py-2.5 text-xs font-semibold uppercase tracking-wider transition-colors border-b-2 whitespace-nowrap cursor-pointer',
          navStore.activeL1TabName.toLowerCase() === tab.tabName.toLowerCase()
            ? 'border-white text-white bg-indigo-800/60'
            : 'border-transparent text-indigo-200 hover:text-white hover:bg-indigo-800/30'
        ]"
      >
        {{ tab.tabTitle }}
      </button>
    </nav>

    <!-- LEVEL 2 (L2) FUNCTIONAL SUBTABS BAR -->
    <nav v-if="navStore.activeSubtabs.length > 0" class="bg-white border-b border-slate-200 px-4 md:px-8 flex items-center space-x-2 overflow-x-auto">
      <button
        v-for="sub in navStore.activeSubtabs"
        :key="sub.tabName"
        type="button"
        @click="handleL2Click(sub)"
        :class="[
          'px-3.5 py-2 text-xs font-medium transition-colors border-b-2 whitespace-nowrap cursor-pointer',
          navStore.activeL2TabName.toLowerCase() === sub.tabName.toLowerCase()
            ? 'border-indigo-600 text-indigo-600 font-semibold'
            : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
        ]"
      >
        {{ sub.tabTitle }}
      </button>
    </nav>

    <!-- Main Workspace Container -->
    <div class="flex-1 flex relative">
      <!-- LEVEL 3 (L3) CONTEXTUAL & PROPERTY SWITCHER SIDEBAR -->
      <aside
        v-if="showSidebar"
        :class="[
          'hidden lg:flex flex-col border-r border-slate-200 bg-white transition-all duration-200 shrink-0 select-none',
          isL3Collapsed ? 'w-12 p-2 items-center' : 'w-64 p-3.5 space-y-4'
        ]"
      >
        <!-- Sidebar Collapse / Expand Toggle Header -->
        <div class="flex items-center justify-between w-full pb-2 border-b border-slate-100">
          <div v-if="!isL3Collapsed" class="flex items-center space-x-1.5 truncate">
            <Building2 v-if="isPropertyContext && hasSidebarProperties" class="h-4 w-4 text-indigo-600 shrink-0" />
            <span class="text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">
              {{ isPropertyContext && hasSidebarProperties ? 'Properties' : 'Context Menus' }}
            </span>
          </div>
          <button
            type="button"
            @click="isL3Collapsed = !isL3Collapsed"
            class="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md transition cursor-pointer"
            :title="isL3Collapsed ? 'Expand sidebar' : 'Collapse sidebar'"
          >
            <ChevronRight v-if="isL3Collapsed" class="h-4 w-4" />
            <ChevronLeft v-else class="h-4 w-4" />
          </button>
        </div>

        <!-- Collapsed Mode Mini-Icons -->
        <div v-if="isL3Collapsed" class="flex flex-col items-center space-y-3 pt-2">
          <NuxtLink
            to="/properties"
            class="p-2 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition"
            title="All Properties"
          >
            <Building2 class="h-5 w-5" />
          </NuxtLink>
        </div>

        <!-- Expanded Mode: Property Switcher & Contextual Menus -->
        <div v-else class="space-y-4 overflow-y-auto max-h-[calc(100vh-140px)] pr-1">
          <!-- Property Switcher (When in Property Context) -->
          <div v-if="isPropertyContext && hasSidebarProperties" class="space-y-3">
            <!-- Filter Properties Input -->
            <div class="relative">
              <Search class="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                v-model="sidebarPropertySearch"
                type="text"
                placeholder="Filter properties..."
                class="w-full pl-8 pr-2.5 py-1 text-xs rounded-md border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <!-- Master Properties Directory Link -->
            <NuxtLink
              to="/properties"
              :class="[
                'flex items-center space-x-2 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors',
                route.path === '/properties'
                  ? 'bg-indigo-50 text-indigo-700'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              ]"
            >
              <Building2 class="h-3.5 w-3.5 shrink-0" />
              <span>All Properties Directory</span>
            </NuxtLink>

            <!-- Grouped Properties by Business Unit (Legacy PHP left.tpl fidelity) -->
            <div
              v-for="group in filteredGroupedProperties"
              :key="group.businessUnitId"
              class="space-y-1 pt-1"
            >
              <div class="flex items-center justify-between text-[11px] font-bold text-slate-400 uppercase tracking-wider px-2">
                <span class="truncate">{{ group.businessUnitName }}</span>
                <span class="text-[10px] text-slate-400 font-normal ml-1">({{ group.properties.length }})</span>
              </div>

              <div class="space-y-0.5">
                <button
                  v-for="prop in group.properties"
                  :key="prop.propertyId"
                  type="button"
                  @click="handlePropertySelect(prop)"
                  :class="[
                    'w-full text-left rounded-md px-2.5 py-1.5 text-xs transition-colors cursor-pointer flex flex-col',
                    (route.path === `/properties/${prop.propertyId}` || propertiesStore.selectedPropertyId === prop.propertyId)
                      ? 'bg-indigo-50 text-indigo-700 font-semibold border-l-2 border-indigo-600 pl-2'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  ]"
                >
                  <span class="truncate">{{ prop.propertyName }}</span>
                  <span class="text-[10px] text-slate-400 truncate font-normal">
                    {{ prop.address }} &middot; {{ prop.unitCount }} units
                  </span>
                </button>
              </div>
            </div>
          </div>

          <!-- Level 3 Contextual Menus (from rnt_menus / rnt_menu_pages) -->
          <div v-if="navStore.contextualMenus.length > 0" class="space-y-4 pt-2 border-t border-slate-100">
            <div v-for="menu in navStore.contextualMenus" :key="menu.menuName" class="space-y-1">
              <div class="text-[11px] font-bold text-slate-400 uppercase tracking-wider px-2">
                {{ menu.menuTitle }}
              </div>
              <div class="space-y-0.5">
                <button
                  v-for="page in menu.pages"
                  :key="page.pageName"
                  type="button"
                  @click="handlePageClick(menu, page)"
                  class="w-full text-left rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  {{ page.pageTitle }}
                </button>
                <a
                  v-for="link in menu.links"
                  :key="link.linkTitle"
                  :href="resolveModernRoute(link.linkUrl)"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="flex items-center justify-between w-full rounded-md px-2.5 py-1.5 text-xs font-medium text-indigo-600 hover:bg-indigo-50 transition-colors"
                >
                  <span>{{ link.linkTitle }}</span>
                  <ExternalLink class="h-3 w-3 ml-1 shrink-0 opacity-70" />
                </a>
              </div>
            </div>
          </div>
        </div>
      </aside>

      <!-- Mobile Dropdown Navigation Drawer -->
      <div
        v-if="isMobileNavOpen"
        class="md:hidden fixed inset-x-0 top-16 z-30 bg-white border-b border-slate-200 p-4 space-y-3 shadow-lg"
      >
        <div>
          <label class="text-xs font-bold text-slate-500 uppercase tracking-wider">Portfolio</label>
          <select
            :value="propertiesStore.selectedBusinessUnitId ?? ''"
            @change="(e: any) => { handleBusinessUnitChange(e.target.value ? Number(e.target.value) : null); isMobileNavOpen = false }"
            class="mt-1 w-full text-sm rounded-md border border-slate-300 p-2 font-medium"
          >
            <option value="" disabled>-- Select a Portfolio --</option>
            <option
              v-for="bu in hierarchicalBusinessUnits"
              :key="bu.id"
              :value="bu.id"
            >
              {{ bu.name }}
            </option>
          </select>
        </div>

        <div>
          <label class="text-xs font-bold text-slate-500 uppercase tracking-wider">Persona Role</label>
          <select
            :value="navStore.activeRole"
            @change="(e: any) => { handleRoleChange(e.target.value); isMobileNavOpen = false }"
            class="mt-1 w-full text-sm rounded-md border border-slate-300 p-2 font-medium text-indigo-700"
          >
            <option v-for="r in navStore.availableRoles" :key="r.roleId" :value="r.roleName">
              {{ r.roleName }}
            </option>
          </select>
        </div>

        <div class="pt-2 border-t border-slate-100 space-y-1">
          <div class="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">Navigation Tabs</div>
          <button
            v-for="tab in navStore.rootTabs"
            :key="tab.tabName"
            type="button"
            @click="() => { handleL1Click(tab); isMobileNavOpen = false }"
            :class="[
              'block w-full text-left rounded-lg px-3 py-2 text-sm font-medium',
              navStore.activeL1TabName.toLowerCase() === tab.tabName.toLowerCase()
                ? 'bg-indigo-50 text-indigo-700 font-semibold'
                : 'text-slate-700 hover:bg-slate-50'
            ]"
          >
            {{ tab.tabTitle }}
          </button>
        </div>

        <!-- Mobile Property Switcher -->
        <div v-if="isPropertyContext && hasSidebarProperties" class="pt-2 border-t border-slate-100 space-y-1">
          <label class="text-xs font-bold text-slate-500 uppercase tracking-wider">Switch Property</label>
          <select
            :value="propertiesStore.selectedPropertyId ?? ''"
            @change="(e: any) => { if (e.target.value) { const p = propertiesStore.properties.find(x => x.propertyId === Number(e.target.value)); if (p) handlePropertySelect(p); isMobileNavOpen = false } }"
            class="mt-1 w-full text-sm rounded-md border border-slate-300 p-2 font-medium"
          >
            <option value="" disabled>-- Select Property --</option>
            <option
              v-for="p in propertiesStore.sidebarProperties"
              :key="p.propertyId"
              :value="p.propertyId"
            >
              {{ p.propertyName }} ({{ p.address }})
            </option>
          </select>
        </div>
      </div>

      <!-- Main Content Stage -->
      <main class="flex-1 p-6 md:p-8 max-w-7xl mx-auto w-full">
        <slot />
      </main>
    </div>

    <!-- AI Transaction Copilot Modal -->
    <TransactionCopilotModal />
  </div>
</template>
