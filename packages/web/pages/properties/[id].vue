<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import { useRoute, useAsyncData } from '#imports'
import { usePropertiesStore } from '@/stores/properties'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from '@/components/ui/table'
import {
  Building2,
  MapPin,
  ChevronLeft,
  Users,
  DollarSign,
  Calendar,
  Layers,
  Wrench,
  Map as MapIcon,
} from 'lucide-vue-next'

const route = useRoute()
const propertiesStore = usePropertiesStore()
const propertyId = computed(() => {
  const id = route.params.id
  return Array.isArray(id) ? id[0] : id
})

export interface PropertyDetail {
  propertyId: number
  businessUnitId?: number
  propertyName: string
  address: string
  city: string
  state: string
  zipcode: string
  unitCount: number
  occupiedUnits: number
  occupancyRate: number
  monthlyGrossRent: number
  latitude: number
  longitude: number
  units: Array<{
    unitId: number
    unitNumber: string
    bedrooms: number
    bathrooms: number
    sqft: number
    targetRent: number
    status: 'OCCUPIED' | 'VACANT' | 'NOTICE' | 'MAINTENANCE'
    tenantName?: string
    leaseEnd?: string
  }>
  actions: Array<{
    actionId: number
    date: string
    description: string
    cost: number
    status: string
  }>
}

const activeTab = ref<'units' | 'financials' | 'maintenance' | 'location'>('units')

const { data: property, pending, error } = await useAsyncData<PropertyDetail>(
  () => `property-detail-${propertyId.value}`,
  () => $fetch(`/api/properties/${propertyId.value}`),
  { watch: [propertyId] }
)

watch(propertyId, (newId) => {
  if (newId) {
    propertiesStore.setSelectedPropertyId(Number(newId))
  }
}, { immediate: true })

watch(property, (newProp) => {
  if (newProp?.businessUnitId) {
    if (!propertiesStore.selectedBusinessUnitId) {
      propertiesStore.selectedBusinessUnitId = newProp.businessUnitId
    }
    if (propertiesStore.properties.length === 0) {
      propertiesStore.fetchProperties(newProp.businessUnitId)
    }
  }
}, { immediate: true })
</script>

<template>
  <div class="space-y-6">
    <!-- Breadcrumb / Back button -->
    <div class="flex items-center space-x-2 text-sm text-slate-500">
      <NuxtLink to="/properties" class="inline-flex items-center hover:text-slate-800">
        <ChevronLeft class="h-4 w-4 mr-1" />
        Back to Properties
      </NuxtLink>
    </div>

    <!-- Loading State -->
    <div v-if="pending" class="text-center py-20 text-slate-500">
      <div class="animate-spin inline-block h-8 w-8 border-2 border-indigo-600 border-t-transparent rounded-full mb-3" />
      <p class="text-sm font-medium">Loading property details...</p>
    </div>

    <!-- Error / Not Found State -->
    <div v-else-if="error || !property" class="bg-slate-50 border border-slate-200 rounded-xl p-10 text-center space-y-4">
      <Building2 class="h-10 w-10 text-slate-400 mx-auto" />
      <h2 class="text-lg font-semibold text-slate-900">Property Not Found</h2>
      <p class="text-sm text-slate-500 max-w-md mx-auto">
        {{ error?.data?.statusMessage || error?.message || `Property #${propertyId} does not exist or could not be loaded.` }}
      </p>
      <NuxtLink to="/properties">
        <Button variant="outline" class="mt-2">Back to Properties Directory</Button>
      </NuxtLink>
    </div>

    <!-- Header Section -->
    <div v-else-if="property" class="space-y-6">
    <div class="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div class="flex items-center space-x-3">
            <h1 class="text-2xl font-bold tracking-tight text-slate-900">
              {{ property.propertyName }}
            </h1>
            <Badge :variant="property.occupancyRate >= 90 ? 'success' : 'warning'">
              {{ property.occupancyRate }}% Occupied
            </Badge>
          </div>
          <div class="flex items-center text-sm text-slate-500 mt-1">
            <MapPin class="h-4 w-4 mr-1 text-slate-400" />
            <span>{{ property.address }}, {{ property.city }}, {{ property.state }} {{ property.zipcode }}</span>
          </div>
        </div>

        <div class="flex items-center space-x-4">
          <div class="text-right">
            <span class="text-xs text-slate-500 uppercase block">Monthly Gross Rent</span>
            <span class="text-xl font-bold text-slate-900 font-mono">
              ${{ property.monthlyGrossRent.toLocaleString() }}
            </span>
          </div>
        </div>
      </div>

      <!-- Navigation Tabs -->
      <div class="flex border-b border-slate-200 space-x-6 text-sm font-medium pt-2">
        <button
          type="button"
          @click="activeTab = 'units'"
          :class="[
            'pb-3 border-b-2 transition-colors flex items-center space-x-1.5',
            activeTab === 'units'
              ? 'border-indigo-600 text-indigo-600 font-semibold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          ]"
        >
          <Layers class="h-4 w-4" />
          <span>Rent Roll & Units ({{ property.units?.length ?? 0 }})</span>
        </button>

        <button
          type="button"
          @click="activeTab = 'financials'"
          :class="[
            'pb-3 border-b-2 transition-colors flex items-center space-x-1.5',
            activeTab === 'financials'
              ? 'border-indigo-600 text-indigo-600 font-semibold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          ]"
        >
          <DollarSign class="h-4 w-4" />
          <span>Financial P&L</span>
        </button>

        <button
          type="button"
          @click="activeTab = 'maintenance'"
          :class="[
            'pb-3 border-b-2 transition-colors flex items-center space-x-1.5',
            activeTab === 'maintenance'
              ? 'border-indigo-600 text-indigo-600 font-semibold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          ]"
        >
          <Wrench class="h-4 w-4" />
          <span>Work Orders & Actions</span>
        </button>

        <button
          type="button"
          @click="activeTab = 'location'"
          :class="[
            'pb-3 border-b-2 transition-colors flex items-center space-x-1.5',
            activeTab === 'location'
              ? 'border-indigo-600 text-indigo-600 font-semibold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          ]"
        >
          <MapIcon class="h-4 w-4" />
          <span>PostGIS GIS Parcel</span>
        </button>
      </div>
    </div>

    <!-- TAB 1: Units & Rent Roll -->
    <div v-if="activeTab === 'units' && property" class="space-y-4">
      <Card v-if="!property.units || property.units.length === 0" class="p-8 text-center text-slate-500">
        No rentable units have been configured for this property.
      </Card>
      <Card v-else>
        <CardContent class="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Unit #</TableHead>
                <TableHead>Layout</TableHead>
                <TableHead>Sq Ft</TableHead>
                <TableHead>Target Rent</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Current Tenant</TableHead>
                <TableHead>Lease Expiration</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow v-for="unit in property.units" :key="unit.unitId">
                <TableCell class="font-bold text-slate-900">{{ unit.unitNumber }}</TableCell>
                <TableCell>{{ unit.bedrooms }} Bed / {{ unit.bathrooms }} Bath</TableCell>
                <TableCell class="font-mono text-xs">{{ unit.sqft }} sqft</TableCell>
                <TableCell class="font-mono font-medium">${{ unit.targetRent.toLocaleString() }}</TableCell>
                <TableCell>
                  <Badge
                    :variant="
                      unit.status === 'OCCUPIED'
                        ? 'success'
                        : unit.status === 'NOTICE'
                        ? 'warning'
                        : unit.status === 'VACANT'
                        ? 'destructive'
                        : 'secondary'
                    "
                  >
                    {{ unit.status }}
                  </Badge>
                </TableCell>
                <TableCell class="font-medium text-slate-800">
                  {{ unit.tenantName || '—' }}
                </TableCell>
                <TableCell class="text-slate-500 text-xs">
                  {{ unit.leaseEnd || '—' }}
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>

    <!-- TAB 2: Financial P&L -->
    <div v-if="activeTab === 'financials' && property" class="grid grid-cols-1 md:grid-cols-3 gap-6">
      <Card class="p-6">
        <h3 class="text-xs font-semibold text-slate-500 uppercase tracking-wider">Gross Operating Income</h3>
        <p class="text-2xl font-bold text-slate-900 font-mono mt-2">
          ${{ (property.monthlyGrossRent * 12).toLocaleString() }} / yr
        </p>
        <p class="text-xs text-slate-500 mt-1">Based on active contracted lease rolls</p>
      </Card>

      <Card class="p-6">
        <h3 class="text-xs font-semibold text-slate-500 uppercase tracking-wider">Operating Expenses (TTM)</h3>
        <p class="text-2xl font-bold text-slate-900 font-mono mt-2">$18,420 / yr</p>
        <p class="text-xs text-slate-500 mt-1">Maintenance, insurance, and utilities</p>
      </Card>

      <Card class="p-6">
        <h3 class="text-xs font-semibold text-emerald-600 uppercase tracking-wider">Net Operating Income (NOI)</h3>
        <p class="text-2xl font-bold text-emerald-700 font-mono mt-2">
          ${{ (property.monthlyGrossRent * 12 - 18420).toLocaleString() }} / yr
        </p>
        <p class="text-xs text-emerald-600 mt-1">Cap Rate: 7.4%</p>
      </Card>
    </div>

    <!-- TAB 3: Maintenance Log -->
    <div v-if="activeTab === 'maintenance' && property" class="space-y-4">
      <Card v-if="!property.actions || property.actions.length === 0" class="p-8 text-center text-slate-500">
        No recorded maintenance actions or work orders for this property.
      </Card>
      <Card v-else>
        <CardContent class="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Description</TableHead>
                <TableHead>Status</TableHead>
                <TableHead class="text-right">Action Cost</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow v-for="action in property.actions" :key="action.actionId">
                <TableCell class="text-xs text-slate-500">{{ action.date }}</TableCell>
                <TableCell class="font-medium text-slate-900">{{ action.description }}</TableCell>
                <TableCell>
                  <Badge variant="secondary">{{ action.status }}</Badge>
                </TableCell>
                <TableCell class="text-right font-mono font-medium">
                  ${{ action.cost.toFixed(2) }}
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>

    <!-- TAB 4: Location & PostGIS Coordinates -->
    <div v-if="activeTab === 'location' && property" class="space-y-4">
      <Card class="p-6 bg-slate-900 text-white">
        <div class="flex items-center justify-between mb-4 border-b border-slate-800 pb-3">
          <div class="flex items-center space-x-2">
            <MapIcon class="h-5 w-5 text-indigo-400" />
            <h3 class="font-bold text-base">PostGIS Parcel Centroid & Bounding Attributes</h3>
          </div>
          <Badge variant="outline" class="text-indigo-300 border-indigo-700">SRID: 4326</Badge>
        </div>
        <div class="space-y-3 text-sm">
          <div>
            <span class="text-slate-400 text-xs uppercase block">Coordinates</span>
            <span class="font-mono text-indigo-300">
              Latitude: {{ property.latitude }}, Longitude: {{ property.longitude }}
            </span>
          </div>
          <div>
            <span class="text-slate-400 text-xs uppercase block">PostGIS WKT Geometry Representation</span>
            <code class="text-xs bg-slate-800 p-2 rounded block font-mono text-emerald-400">
              POINT({{ property.longitude }} {{ property.latitude }})
            </code>
          </div>
        </div>
      </Card>
    </div>
    </div>
  </div>
</template>
