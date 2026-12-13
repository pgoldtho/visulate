<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from '#imports'
import { useNavigationStore } from '@/stores/navigation'
import { usePropertiesStore } from '@/stores/properties'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Layers,
  Building2,
  Receipt,
  Scale,
  Sparkles,
  ArrowRight,
  FolderTree,
  UserCheck,
  CheckCircle,
} from 'lucide-vue-next'

const route = useRoute()
const navStore = useNavigationStore()
const propertiesStore = usePropertiesStore()

// Resolve human-readable title based on active tab or route slug
const activeTabInfo = computed(() => {
  const currentPath = route.path
  // Check active subtab
  const sub = navStore.activeSubtabs.find(s => s.tabHref === currentPath)
  if (sub) {
    return { title: sub.tabTitle, category: navStore.activeL1TabName }
  }
  // Check any tab in store
  const anyTab = navStore.tabs.find(t => t.tabHref === currentPath)
  if (anyTab) {
    return { title: anyTab.tabTitle, category: anyTab.parentTab || anyTab.tabName }
  }
  // Fallback formatting from slug
  const slugParts = Array.isArray(route.params.slug) ? route.params.slug : [route.params.slug || '']
  const rawName = slugParts[slugParts.length - 1] || 'workspace'
  const title = rawName
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (c: string) => c.toUpperCase())
  const category = slugParts.length > 1 ? slugParts[0].toUpperCase() : 'WORKSPACE'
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
