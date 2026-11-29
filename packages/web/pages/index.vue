<script setup lang="ts">
import { ref } from 'vue'
import { useAsyncData } from '#imports'
import { usePropertiesStore } from '@/stores/properties'
import { useCopilotStore } from '@/stores/copilot'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Building2,
  Users,
  DollarSign,
  AlertTriangle,
  ArrowUpRight,
  Sparkles,
  Receipt,
  FileCheck2,
} from 'lucide-vue-next'

const propertiesStore = usePropertiesStore()
const copilotStore = useCopilotStore()

if (propertiesStore.businessUnits.length === 0) {
  await propertiesStore.fetchBusinessUnits()
}

interface DashboardSummary {
  totalProperties: number
  totalUnits: number
  occupiedUnits: number
  occupancyRate: number
  totalArOutstanding: number
  delinquentAccountsCount: number
  monthlyGrossRent: number
  recentTransactions: Array<{
    id: number
    date: string
    type: string
    description: string
    amount: number
    account: string
  }>
}

const { data: stats } = await useAsyncData<DashboardSummary | null>(
  'dashboard-stats',
  async () => {
    if (!propertiesStore.selectedBusinessUnitId) return null
    return $fetch('/api/dashboard/stats', {
      params: { businessUnitId: propertiesStore.selectedBusinessUnitId },
    })
  },
  { watch: [() => propertiesStore.selectedBusinessUnitId] }
)
</script>

<template>
  <div class="space-y-8">
    <!-- Portfolio Selection Warning if none selected -->
    <div
      v-if="!propertiesStore.selectedBusinessUnitId"
      class="p-4 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 flex items-center justify-between"
    >
      <div class="flex items-center space-x-2">
        <AlertTriangle class="h-5 w-5 text-amber-600 shrink-0" />
        <span class="text-sm font-medium">Please select a portfolio from the dropdown list in the navigation bar to view live property metrics.</span>
      </div>
    </div>

    <!-- Hero / Action Banner -->
    <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-5">
      <div>
        <h1 class="text-3xl font-bold tracking-tight text-slate-900">Portfolio Dashboard</h1>
        <p class="text-sm text-slate-500 mt-1">
          Active Portfolio: <span class="font-semibold text-slate-800">{{ propertiesStore.selectedBusinessUnit?.name || 'None Selected' }}</span>
        </p>
      </div>

      <div class="flex items-center space-x-3">
        <Button
          @click="copilotStore.openModal()"
          class="bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm flex items-center space-x-1.5"
        >
          <Sparkles class="h-4 w-4" />
          <span>Quick Copilot</span>
        </Button>
        <Button to="/billing" variant="outline">
          Generate Rent Roll
        </Button>
      </div>
    </div>

    <!-- Top KPI Metric Cards -->
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
      <Card class="hover:shadow-sm transition">
        <CardHeader class="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle class="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Total Properties
          </CardTitle>
          <Building2 class="h-4 w-4 text-indigo-600" />
        </CardHeader>
        <CardContent>
          <div class="text-2xl font-bold text-slate-900">
            {{ stats?.totalProperties ?? 0 }}
          </div>
          <p class="text-xs text-slate-500 mt-1">
            {{ stats?.totalUnits ?? 0 }} rentable units managed
          </p>
        </CardContent>
      </Card>

      <Card class="hover:shadow-sm transition">
        <CardHeader class="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle class="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Portfolio Occupancy
          </CardTitle>
          <Users class="h-4 w-4 text-emerald-600" />
        </CardHeader>
        <CardContent>
          <div class="text-2xl font-bold text-slate-900">
            {{ stats?.occupancyRate ?? 0 }}%
          </div>
          <p class="text-xs text-emerald-600 font-medium mt-1 flex items-center">
            <ArrowUpRight class="h-3.5 w-3.5 mr-0.5" />
            {{ stats?.occupiedUnits ?? 0 }} of {{ stats?.totalUnits ?? 0 }} units occupied
          </p>
        </CardContent>
      </Card>

      <Card class="hover:shadow-sm transition">
        <CardHeader class="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle class="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Monthly Rent Roll
          </CardTitle>
          <DollarSign class="h-4 w-4 text-blue-600" />
        </CardHeader>
        <CardContent>
          <div class="text-2xl font-bold text-slate-900">
            ${{ (stats?.monthlyGrossRent ?? 0).toLocaleString() }}
          </div>
          <p class="text-xs text-slate-500 mt-1">
            Contracted monthly lease revenues
          </p>
        </CardContent>
      </Card>

      <Card class="hover:shadow-sm transition border-rose-200">
        <CardHeader class="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle class="text-xs font-semibold uppercase tracking-wider text-rose-600">
            Delinquent Receivables
          </CardTitle>
          <AlertTriangle class="h-4 w-4 text-rose-600" />
        </CardHeader>
        <CardContent>
          <div class="text-2xl font-bold text-rose-700">
            ${{ (stats?.totalArOutstanding ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2 }) }}
          </div>
          <p class="text-xs text-rose-600 mt-1">
            {{ stats?.delinquentAccountsCount ?? 0 }} accounts past due
          </p>
        </CardContent>
      </Card>
    </div>

    <!-- Quick Navigation Tiles -->
    <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
      <Card class="p-6 bg-gradient-to-br from-indigo-50/50 to-white border-indigo-100 flex flex-col justify-between">
        <div>
          <div class="h-10 w-10 rounded-lg bg-indigo-600 flex items-center justify-center text-white mb-4">
            <Building2 class="h-5 w-5" />
          </div>
          <h3 class="font-bold text-base text-slate-900">Properties & Leases</h3>
          <p class="text-sm text-slate-500 mt-1">
            Review unit inventories, PostGIS boundary coordinates, tenant assignments, and rent rolls.
          </p>
        </div>
        <NuxtLink to="/properties" class="mt-4">
          <Button variant="outline" class="w-full">Open Properties Directory</Button>
        </NuxtLink>
      </Card>

      <Card class="p-6 bg-gradient-to-br from-emerald-50/50 to-white border-emerald-100 flex flex-col justify-between">
        <div>
          <div class="h-10 w-10 rounded-lg bg-emerald-600 flex items-center justify-center text-white mb-4">
            <Receipt class="h-5 w-5" />
          </div>
          <h3 class="font-bold text-base text-slate-900">Billing & Receivables</h3>
          <p class="text-sm text-slate-500 mt-1">
            Run automated monthly rent billing batches, track aged receivables, and allocate collections.
          </p>
        </div>
        <NuxtLink to="/billing" class="mt-4">
          <Button variant="outline" class="w-full">Manage Rent Roll & AR</Button>
        </NuxtLink>
      </Card>

      <Card class="p-6 bg-gradient-to-br from-amber-50/50 to-white border-amber-100 flex flex-col justify-between">
        <div>
          <div class="h-10 w-10 rounded-lg bg-amber-600 flex items-center justify-center text-white mb-4">
            <FileCheck2 class="h-5 w-5" />
          </div>
          <h3 class="font-bold text-base text-slate-900">GL Trial Balance</h3>
          <p class="text-sm text-slate-500 mt-1">
            Verify zero-variance double-entry balancing across debit and credit chart-of-accounts.
          </p>
        </div>
        <NuxtLink to="/accounting/trial-balance" class="mt-4">
          <Button variant="outline" class="w-full">View Trial Balance</Button>
        </NuxtLink>
      </Card>
    </div>

    <!-- Recent Activity & Ledger Transactions -->
    <Card>
      <CardHeader class="flex flex-row items-center justify-between pb-4">
        <div>
          <CardTitle class="text-base font-semibold text-slate-900">Recent Accounting & Tenancy Activity</CardTitle>
          <p class="text-xs text-slate-500 mt-0.5">Real-time double-entry journal postings and tenant events</p>
        </div>
        <Button to="/accounting/trial-balance" variant="ghost" size="sm" class="text-xs">
          View All Transactions
        </Button>
      </CardHeader>
      <CardContent class="p-0">
        <div v-if="stats?.recentTransactions && stats.recentTransactions.length > 0" class="divide-y divide-slate-100">
          <div
            v-for="item in stats.recentTransactions"
            :key="item.id"
            class="flex items-center justify-between p-4 hover:bg-slate-50/60 transition"
          >
            <div class="space-y-1">
              <div class="flex items-center space-x-2">
                <Badge :variant="item.type === 'PAYMENT' ? 'success' : item.type === 'BILL' ? 'destructive' : 'secondary'">
                  {{ item.type }}
                </Badge>
                <span class="text-sm font-medium text-slate-900">{{ item.description }}</span>
              </div>
              <div class="text-xs text-slate-500 flex items-center space-x-3">
                <span>{{ item.date }}</span>
                <span>&bull;</span>
                <span class="font-mono">{{ item.account }}</span>
              </div>
            </div>
            <div :class="['font-mono font-semibold text-sm', item.amount > 0 ? 'text-emerald-600' : 'text-slate-900']">
              {{ item.amount > 0 ? '+' : '' }}${{ Math.abs(item.amount).toLocaleString(undefined, { minimumFractionDigits: 2 }) }}
            </div>
          </div>
        </div>
        <div v-else class="p-8 text-center text-sm text-slate-500">
          No recent activity found for this portfolio.
        </div>
      </CardContent>
    </Card>
  </div>
</template>
