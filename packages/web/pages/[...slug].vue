<script setup lang="ts">
import { computed, watch } from 'vue'
import { useRoute, useAsyncData } from '#imports'
import { useNavigationStore } from '@/stores/navigation'
import { usePropertiesStore } from '@/stores/properties'
import { isPropertyScopedContext } from '@/utils/navigation-sync'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Building2,
  MapPin,
  Receipt,
  Scale,
  Sparkles,
  ArrowRight,
  FolderTree,
  UserCheck,
  CheckCircle,
  FileText,
} from 'lucide-vue-next'

interface CmsPageContent {
  tabName: string
  menuName: string
  pageName: string
  subPage: string
  pageTitle: string
  headerContent?: string | null
  bodyContent?: string | null
}

const route = useRoute()
const navStore = useNavigationStore()
const propertiesStore = usePropertiesStore()

const slugParts = computed<string[]>(() => {
  const raw = route.params.slug
  if (Array.isArray(raw)) return raw.filter(Boolean)
  return raw ? [String(raw)] : []
})

// Keep selectedPropertyId synchronized with ?propId= query param
watch(
  () => route.query?.propId,
  (val) => {
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      const id = Number(val)
      if (!Number.isNaN(id) && id > 0) {
        propertiesStore.setSelectedPropertyId(id)
      }
    }
  },
  { immediate: true }
)

const isPropertyContext = computed(() =>
  isPropertyScopedContext(navStore.activeL1TabName, route.path)
)

const selectedProperty = computed(() => propertiesStore.selectedProperty)

// Detect /content/<tabName>/<menuName>/<pageName> CMS contextual page routes
const cmsPageParams = computed(() => {
  const parts = slugParts.value
  if (parts.length >= 4 && parts[0].toLowerCase() === 'content') {
    return {
      tabName: decodeURIComponent(parts[1]),
      menuName: decodeURIComponent(parts[2]),
      pageName: decodeURIComponent(parts[3]),
      subPage: route.query?.subPage ? String(route.query.subPage) : '1',
    }
  }
  return null
})

const { data: cmsPage } = await useAsyncData<CmsPageContent | null>(
  () =>
    cmsPageParams.value
      ? `cms-page-${cmsPageParams.value.tabName}-${cmsPageParams.value.menuName}-${cmsPageParams.value.pageName}-${cmsPageParams.value.subPage}`
      : 'cms-page-none',
  async () => {
    const p = cmsPageParams.value
    if (!p) return null
    try {
      return await $fetch<CmsPageContent | null>(
        `/api/v1/navigation/pages/${encodeURIComponent(p.tabName)}/${encodeURIComponent(p.menuName)}/${encodeURIComponent(p.pageName)}`,
        { params: { subPage: p.subPage } }
      )
    } catch {
      return null
    }
  },
  { watch: [cmsPageParams] }
)

// Resolve human-readable title based on CMS page, active L2 tab, or route slug
const activeTabInfo = computed(() => {
  if (cmsPage.value?.pageTitle) {
    return {
      title: cmsPage.value.pageTitle,
      category: navStore.activeL1TabName || cmsPage.value.tabName,
    }
  }
  const activeSub = navStore.activeL2Tab
  if (activeSub && activeSub.tabHref === route.path) {
    return { title: activeSub.tabTitle, category: navStore.activeL1TabName }
  }
  const currentPath = route.path
  const sub = navStore.activeSubtabs.find(s => s.tabHref === currentPath)
  if (sub) {
    return { title: sub.tabTitle, category: navStore.activeL1TabName }
  }
  const anyTab = navStore.tabs.find(t => t.tabHref === currentPath)
  if (anyTab) {
    return { title: anyTab.tabTitle, category: anyTab.parentTab || anyTab.tabName }
  }
  const parts = slugParts.value
  const rawName = parts[parts.length - 1] || 'workspace'
  const title = rawName
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (c: string) => c.toUpperCase())
  const category = parts.length > 1 ? parts[0].toUpperCase() : 'WORKSPACE'
  return { title, category }
})

const activeBusinessUnitName = computed(() => {
  const bu = propertiesStore.businessUnits.find(b => b.id === propertiesStore.selectedBusinessUnitId)
  return bu ? bu.name : 'All Portfolios (Consolidated)'
})
</script>

<template>
  <div class="space-y-6">
    <!-- Breadcrumb & Workspace Title -->
    <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200">
      <div>
        <div class="flex items-center space-x-2 text-xs font-semibold uppercase tracking-wider text-indigo-600 mb-1">
          <span>{{ activeTabInfo.category }}</span>
          <span>&middot;</span>
          <span class="text-slate-400">Modernized Route</span>
        </div>
        <h1 class="text-2xl font-bold tracking-tight text-slate-900">
          {{ activeTabInfo.title }}
        </h1>
        <p class="text-sm text-slate-500 mt-1">
          Role-tailored workspace view under the <span class="font-medium text-slate-700">{{ navStore.activeRole }}</span> persona.
        </p>
      </div>

      <!-- Persona & Portfolio Pills -->
      <div class="flex items-center space-x-2">
        <Badge variant="outline" class="flex items-center space-x-1.5 px-3 py-1 bg-white">
          <FolderTree class="h-3.5 w-3.5 text-indigo-600" />
          <span class="text-xs font-semibold text-slate-700">{{ activeBusinessUnitName }}</span>
        </Badge>
        <Badge class="bg-indigo-600 text-white flex items-center space-x-1 px-3 py-1">
          <UserCheck class="h-3.5 w-3.5" />
          <span class="text-xs font-semibold">{{ navStore.activeRole }}</span>
        </Badge>
      </div>
    </div>

    <!-- Selected Property Context Card (when viewing a property/tenant L2 sub-page with an active property) -->
    <Card
      v-if="isPropertyContext && selectedProperty"
      class="border-indigo-200 bg-white shadow-xs"
    >
      <CardHeader class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3">
        <div>
          <div class="flex items-center space-x-2">
            <Building2 class="h-4 w-4 text-indigo-600 shrink-0" />
            <CardTitle class="text-base font-bold text-slate-900">
              {{ selectedProperty.propertyName }}
            </CardTitle>
            <Badge :variant="selectedProperty.occupancyRate >= 90 ? 'success' : 'warning'">
              {{ selectedProperty.occupancyRate }}% Occupied
            </Badge>
          </div>
          <div class="flex items-center text-xs text-slate-500 mt-1">
            <MapPin class="h-3.5 w-3.5 mr-1 text-slate-400 shrink-0" />
            <span>{{ selectedProperty.address }}</span>
            <span v-if="selectedProperty.city">, {{ selectedProperty.city }}</span>
            <span v-if="selectedProperty.state">, {{ selectedProperty.state }}</span>
          </div>
        </div>
        <div class="flex items-center space-x-3">
          <div class="text-right">
            <span class="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">
              Monthly Rent Roll
            </span>
            <span class="text-sm font-bold font-mono text-slate-900">
              ${{ selectedProperty.monthlyGrossRent.toLocaleString() }}
            </span>
          </div>
          <NuxtLink :to="`/properties/${selectedProperty.propertyId}`">
            <Button variant="outline" size="sm" class="text-xs">
              Property Details
            </Button>
          </NuxtLink>
        </div>
      </CardHeader>
      <CardContent class="pt-0">
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 rounded-lg p-3 border border-slate-100 text-xs">
          <div>
            <span class="text-slate-500 block">Property ID</span>
            <span class="font-semibold font-mono text-slate-900">#{{ selectedProperty.propertyId }}</span>
          </div>
          <div>
            <span class="text-slate-500 block">Units Occupied</span>
            <span class="font-semibold text-slate-900">
              {{ selectedProperty.occupiedUnits }} / {{ selectedProperty.unitCount }}
            </span>
          </div>
          <div>
            <span class="text-slate-500 block">Active Sub-Page</span>
            <span class="font-semibold text-indigo-700">{{ activeTabInfo.title }}</span>
          </div>
          <div>
            <span class="text-slate-500 block">Portfolio</span>
            <span class="font-semibold text-slate-900 truncate block">{{ activeBusinessUnitName }}</span>
          </div>
        </div>
      </CardContent>
    </Card>

    <!-- Database CMS Content Card (when viewing a contextual rnt_menu_pages item) -->
    <Card v-if="cmsPage && (cmsPage.bodyContent || cmsPage.headerContent)" class="border-slate-200 bg-white">
      <CardHeader>
        <div class="flex items-center space-x-2 text-indigo-700 font-semibold text-xs uppercase tracking-wider">
          <FileText class="h-4 w-4" />
          <span>{{ cmsPage.tabName }} &middot; {{ cmsPage.menuName }}</span>
        </div>
        <CardTitle class="text-lg">{{ cmsPage.pageTitle }}</CardTitle>
      </CardHeader>
      <CardContent>
        <div
          v-if="cmsPage.bodyContent"
          class="prose prose-sm max-w-none text-slate-700"
          v-html="cmsPage.bodyContent"
        />
        <p v-else class="text-sm text-slate-500">
          No body content is configured for this page yet.
        </p>
      </CardContent>
    </Card>

    <!-- Active Operational Context Card -->
    <Card class="border-indigo-100 bg-linear-to-r from-indigo-50/50 via-white to-slate-50">
      <CardHeader>
        <div class="flex items-center space-x-2 text-indigo-700 font-semibold text-sm">
          <CheckCircle class="h-4 w-4" />
          <span>Active Operational View</span>
        </div>
        <CardTitle class="text-lg">Section Route: {{ route.path }}</CardTitle>
        <CardDescription>
          This screen is integrated into the modernized 3-tier dynamic navigation hierarchy. Legacy .php paths have been translated to clean Nuxt web routes.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
          <NuxtLink to="/properties" class="block">
            <div class="p-4 rounded-lg bg-white border border-slate-200 hover:border-indigo-500 hover:shadow-xs transition group cursor-pointer">
              <div class="flex items-center justify-between text-slate-900 font-semibold text-sm">
                <span class="flex items-center space-x-2">
                  <Building2 class="h-4 w-4 text-indigo-600" />
                  <span>Properties</span>
                </span>
                <ArrowRight class="h-4 w-4 text-slate-400 group-hover:text-indigo-600 transition" />
              </div>
              <p class="text-xs text-slate-500 mt-2">Inspect parcels, units, occupancy, and geospatial locations.</p>
            </div>
          </NuxtLink>

          <NuxtLink to="/billing" class="block">
            <div class="p-4 rounded-lg bg-white border border-slate-200 hover:border-indigo-500 hover:shadow-xs transition group cursor-pointer">
              <div class="flex items-center justify-between text-slate-900 font-semibold text-sm">
                <span class="flex items-center space-x-2">
                  <Receipt class="h-4 w-4 text-indigo-600" />
                  <span>Billing & AR</span>
                </span>
                <ArrowRight class="h-4 w-4 text-slate-400 group-hover:text-indigo-600 transition" />
              </div>
              <p class="text-xs text-slate-500 mt-2">Generate monthly rent rolls and review aging receivables.</p>
            </div>
          </NuxtLink>

          <NuxtLink to="/accounting/trial-balance" class="block">
            <div class="p-4 rounded-lg bg-white border border-slate-200 hover:border-indigo-500 hover:shadow-xs transition group cursor-pointer">
              <div class="flex items-center justify-between text-slate-900 font-semibold text-sm">
                <span class="flex items-center space-x-2">
                  <Scale class="h-4 w-4 text-indigo-600" />
                  <span>Trial Balance</span>
                </span>
                <ArrowRight class="h-4 w-4 text-slate-400 group-hover:text-indigo-600 transition" />
              </div>
              <p class="text-xs text-slate-500 mt-2">Double-entry General Ledger verification and period balances.</p>
            </div>
          </NuxtLink>

          <NuxtLink to="/ai-assistant" class="block">
            <div class="p-4 rounded-lg bg-white border border-slate-200 hover:border-indigo-500 hover:shadow-xs transition group cursor-pointer">
              <div class="flex items-center justify-between text-slate-900 font-semibold text-sm">
                <span class="flex items-center space-x-2">
                  <Sparkles class="h-4 w-4 text-indigo-600" />
                  <span>AI Copilot</span>
                </span>
                <ArrowRight class="h-4 w-4 text-slate-400 group-hover:text-indigo-600 transition" />
              </div>
              <p class="text-xs text-slate-500 mt-2">Multimodal OCR bill intake and natural language transactions.</p>
            </div>
          </NuxtLink>
        </div>
      </CardContent>
    </Card>
  </div>
</template>
