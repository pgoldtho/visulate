<script setup lang="ts">
import { ref, computed } from 'vue'
import { useAsyncData } from '#imports'
import { usePropertiesStore } from '@/stores/properties'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import {
  Building2,
  Search,
  MapPin,
  Grid,
  Map as MapIcon,
  Home,
  DollarSign,
  AlertTriangle,
  RefreshCw,
} from 'lucide-vue-next'

export interface PropertySummary {
  propertyId: number
  propertyName: string
  address: string
  unitCount: number
  occupiedUnits: number
  monthlyGrossRent: number
  occupancyRate: number
  city?: string
  state?: string
  latitude?: number
  longitude?: number
  businessUnitId?: number
  status?: string
}

const propertiesStore = usePropertiesStore()
const searchQuery = ref('')
const viewMode = ref<'grid' | 'map'>('grid')

if (propertiesStore.businessUnits.length === 0) {
  await propertiesStore.fetchBusinessUnits()
}

const { data: properties, pending, error, refresh } = await useAsyncData<PropertySummary[]>(
  'properties-list',
  async () => {
    const buId = propertiesStore.selectedBusinessUnitId
    const data = await $fetch<PropertySummary[]>('/api/properties', {
      params: buId ? { businessId: buId } : {},
    })
    const list = data || []
    propertiesStore.properties = list
    propertiesStore.setSelectedPropertyId(null)
    return list
  },
  { watch: [() => propertiesStore.selectedBusinessUnitId] }
)

const filteredProperties = computed(() => {
  const list = properties.value || []
  const q = searchQuery.value.toLowerCase().trim()
  if (!q) return list
  return list.filter(p =>
    p.propertyName?.toLowerCase().includes(q) ||
    p.address?.toLowerCase().includes(q) ||
    (p.city && p.city.toLowerCase().includes(q))
  )
})
</script>

<template>
  <div class="space-y-6">
    <!-- Portfolio Selection Alert -->
    <div
      v-if="!propertiesStore.selectedBusinessUnitId"
      class="p-4 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 flex items-center justify-between"
    >
      <div class="flex items-center space-x-2">
        <AlertTriangle class="h-5 w-5 text-amber-600 shrink-0" />
        <span class="text-sm font-medium">Please select a portfolio from the dropdown above to view properties.</span>
      </div>
    </div>

    <!-- Header -->
    <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div>
        <h1 class="text-3xl font-bold tracking-tight text-slate-900">Properties Directory</h1>
        <p class="text-sm text-slate-500 mt-1">
          Manage real estate assets, rentable units, PostGIS parcel locations, and active leases.
        </p>
      </div>

      <div class="flex items-center space-x-2">
        <!-- View Toggle -->
        <div class="flex items-center border border-slate-200 rounded-lg p-1 bg-white">
          <button
            type="button"
            @click="viewMode = 'grid'"
            :class="[
              'p-1.5 rounded-md text-xs font-medium flex items-center space-x-1',
              viewMode === 'grid' ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:text-slate-900'
            ]"
          >
            <Grid class="h-3.5 w-3.5" />
            <span>Grid</span>
          </button>
          <button
            type="button"
            @click="viewMode = 'map'"
            :class="[
              'p-1.5 rounded-md text-xs font-medium flex items-center space-x-1',
              viewMode === 'map' ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:text-slate-900'
            ]"
          >
            <MapIcon class="h-3.5 w-3.5" />
            <span>GIS Map</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Search / Filter Bar -->
    <div class="flex items-center space-x-3">
      <div class="relative flex-1 max-w-md">
        <Search class="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <Input
          v-model="searchQuery"
          placeholder="Filter properties by name, address, or city..."
          class="pl-9 bg-white"
        />
      </div>
    </div>

    <!-- Loading indicator -->
    <div v-if="pending" class="text-center py-16 text-slate-500">
      <div class="animate-spin inline-block h-6 w-6 border-2 border-indigo-600 border-t-transparent rounded-full mb-2" />
      <p>Loading real estate assets...</p>
    </div>

    <!-- Error State -->
    <div v-else-if="error" class="bg-rose-50 border border-rose-200 rounded-xl p-8 text-center space-y-3">
      <AlertTriangle class="h-8 w-8 text-rose-500 mx-auto" />
      <h3 class="text-base font-semibold text-rose-900">Failed to Load Properties</h3>
      <p class="text-sm text-rose-600 max-w-md mx-auto">
        {{ error?.message || 'Unable to connect to the properties backend service. Please ensure the backend is running.' }}
      </p>
      <Button @click="() => refresh()" variant="outline" class="border-rose-300 text-rose-700 hover:bg-rose-100">
        <RefreshCw class="h-3.5 w-3.5 mr-1.5" />
        Retry
      </Button>
    </div>

    <!-- Empty State -->
    <div v-else-if="filteredProperties.length === 0" class="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-4">
      <Building2 class="h-12 w-12 text-slate-300 mx-auto" />
      <div class="space-y-1">
        <h3 class="text-base font-semibold text-slate-800">
          {{ searchQuery ? 'No matching properties found' : 'No properties in this portfolio' }}
        </h3>
        <p class="text-sm text-slate-500 max-w-md mx-auto">
          {{ searchQuery ? `No real estate assets match "${searchQuery}". Try adjusting your keywords or clearing the filter.` : 'There are currently no real estate assets registered for this business unit.' }}
        </p>
      </div>
      <div v-if="searchQuery" class="pt-2">
        <Button @click="searchQuery = ''" variant="outline" size="sm">
          Clear Search Filter
        </Button>
      </div>
    </div>

    <!-- GIS Map View Mode -->
    <div v-else-if="viewMode === 'map'" class="space-y-4">
      <Card class="p-6 bg-slate-900 text-white">
        <div class="flex items-center justify-between mb-4 border-b border-slate-800 pb-3">
          <div class="flex items-center space-x-2">
            <MapPin class="h-5 w-5 text-indigo-400" />
            <h3 class="font-bold text-base">PostGIS Spatial Parcel Geometries</h3>
          </div>
          <Badge variant="outline" class="text-indigo-300 border-indigo-700">SRID: 4326 (WGS 84)</Badge>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div
            v-for="prop in filteredProperties"
            :key="prop.propertyId"
            class="p-4 rounded-lg bg-slate-800/80 border border-slate-700 space-y-2"
          >
            <div class="font-semibold text-sm">{{ prop.propertyName }}</div>
            <div class="text-xs text-slate-400 truncate">{{ prop.address }}</div>
            <div class="text-xs font-mono text-indigo-300">
              POINT({{ prop.longitude ?? -80.6081 }} {{ prop.latitude ?? 28.0836 }})
            </div>
            <NuxtLink :to="`/properties/${prop.propertyId}`" class="text-xs text-indigo-400 hover:underline block pt-1">
              View Property Details &rarr;
            </NuxtLink>
          </div>
        </div>
      </Card>
    </div>

    <!-- Property Cards Grid -->
    <div v-else class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      <Card
        v-for="prop in filteredProperties"
        :key="prop.propertyId"
        class="hover:shadow-md transition-shadow flex flex-col justify-between"
      >
        <div>
          <CardHeader class="flex flex-row items-start justify-between space-y-0 pb-3">
            <div class="space-y-1 pr-2">
              <CardTitle class="text-base font-semibold text-slate-900 line-clamp-1">
                {{ prop.propertyName }}
              </CardTitle>
              <div class="flex items-center text-xs text-slate-500">
                <MapPin class="mr-1 h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span class="truncate">{{ prop.address }}</span>
              </div>
            </div>
            <Badge :variant="prop.occupancyRate >= 90 ? 'success' : prop.occupancyRate >= 70 ? 'warning' : 'destructive'">
              {{ prop.occupancyRate }}% Occupied
            </Badge>
          </CardHeader>

          <CardContent class="space-y-4 pt-1">
            <div class="grid grid-cols-2 gap-2 text-sm bg-slate-50 p-3 rounded-lg border border-slate-100">
              <div>
                <span class="text-xs text-slate-500 block">Units</span>
                <span class="font-semibold text-slate-900">{{ prop.occupiedUnits }} / {{ prop.unitCount }}</span>
              </div>
              <div class="text-right">
                <span class="text-xs text-slate-500 block">Gross Rent</span>
                <span class="font-semibold text-slate-900 font-mono">
                  ${{ prop.monthlyGrossRent.toLocaleString() }}
                </span>
              </div>
            </div>
          </CardContent>
        </div>

        <div class="p-6 pt-0">
          <NuxtLink :to="`/properties/${prop.propertyId}`" class="block w-full">
            <Button variant="outline" class="w-full text-xs">
              View Units, Leases & Financials
            </Button>
          </NuxtLink>
        </div>
      </Card>
    </div>
  </div>
</template>
