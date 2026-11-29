<script setup lang="ts">
import { ref } from 'vue'
import { useAsyncData } from '#imports'
import { usePropertiesStore } from '@/stores/properties'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from '@/components/ui/table'
import {
  Receipt,
  AlertCircle,
  AlertTriangle,
  Play,
  Search,
  CheckCircle2,
  Calendar,
  DollarSign,
} from 'lucide-vue-next'

export interface AgingBucketSummary {
  current: number
  days30: number
  days60: number
  days90Plus: number
  totalOutstanding: number
}

export interface ReceivableItem {
  arId: number
  invoiceDate: string
  dueDate: string
  propertyName: string
  unitNumber: string
  tenantName: string
  chargeType: string
  amount: number
  amountPaid: number
  balance: number
  status: 'OPEN' | 'PARTIAL' | 'PAID'
}

const propertiesStore = usePropertiesStore()
const filterStatus = ref<'ALL' | 'OPEN' | 'PARTIAL' | 'PAID'>('ALL')
const tenantSearch = ref('')
const isRunningBatch = ref(false)
const batchMessage = ref<string | null>(null)

if (propertiesStore.businessUnits.length === 0) {
  await propertiesStore.fetchBusinessUnits()
}

const { data: rentRollData, refresh } = await useAsyncData<{
  aging: AgingBucketSummary
  receivables: ReceivableItem[]
}>(
  'rent-roll-receivables',
  async () => {
    if (!propertiesStore.selectedBusinessUnitId) {
      return {
        aging: { current: 0, days30: 0, days60: 0, days90Plus: 0, totalOutstanding: 0 },
        receivables: [],
      }
    }
    return $fetch('/api/billing/rent-roll', {
      params: { businessId: propertiesStore.selectedBusinessUnitId },
    })
  },
  { watch: [() => propertiesStore.selectedBusinessUnitId] }
)

async function triggerRentRollBatch() {
  if (!propertiesStore.selectedBusinessUnitId) {
    batchMessage.value = 'Please select a portfolio before running rent roll.'
    return
  }
  isRunningBatch.value = true
  batchMessage.value = null
  try {
    const res = await $fetch<{ chargesGenerated: number; totalAmount: number }>('/api/billing/generate-rent-roll', {
      method: 'POST',
      body: {
        businessId: propertiesStore.selectedBusinessUnitId,
        period: new Date().toISOString().slice(0, 7),
      },
    })
    batchMessage.value = `Successfully generated ${res.chargesGenerated} rent charges totaling $${res.totalAmount.toLocaleString()}.`
    await refresh()
  } catch (err: any) {
    batchMessage.value = 'Failed to generate rent roll batch.'
  } finally {
    isRunningBatch.value = false
  }
}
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
        <span class="text-sm font-medium">Please select a portfolio from the dropdown above to view billing and accounts receivable.</span>
      </div>
    </div>

    <!-- Header -->
    <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div>
        <h1 class="text-3xl font-bold tracking-tight text-slate-900">Billing & Rent Roll</h1>
        <p class="text-sm text-slate-500 mt-1">
          Automate monthly rent roll generation, monitor delinquent receivables, and audit collections.
        </p>
      </div>

      <div class="flex items-center space-x-3">
        <Button
          @click="triggerRentRollBatch()"
          :disabled="isRunningBatch"
          class="bg-indigo-600 hover:bg-indigo-700 text-white flex items-center space-x-1.5"
        >
          <Play class="h-4 w-4" />
          <span>{{ isRunningBatch ? 'Generating Charges...' : 'Run Monthly Rent Roll' }}</span>
        </Button>
      </div>
    </div>

    <!-- Batch feedback banner -->
    <div
      v-if="batchMessage"
      class="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center space-x-2"
    >
      <CheckCircle2 class="h-4 w-4 shrink-0 text-emerald-600" />
      <span>{{ batchMessage }}</span>
    </div>

    <!-- AR Aging Summary Cards -->
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <Card class="border-emerald-200 bg-emerald-50/30">
        <CardHeader class="pb-2">
          <CardTitle class="text-xs font-semibold uppercase text-emerald-800">Current (0-30 Days)</CardTitle>
        </CardHeader>
        <CardContent>
          <div class="text-2xl font-bold text-emerald-900 font-mono">
            ${{ (rentRollData?.aging.current ?? 45200).toLocaleString(undefined, { minimumFractionDigits: 2 }) }}
          </div>
          <p class="text-xs text-emerald-700 mt-1">Billed on current monthly rent rolls</p>
        </CardContent>
      </Card>

      <Card class="border-amber-200 bg-amber-50/30">
        <CardHeader class="pb-2">
          <CardTitle class="text-xs font-semibold uppercase text-amber-800">31-60 Days Overdue</CardTitle>
        </CardHeader>
        <CardContent>
          <div class="text-2xl font-bold text-amber-900 font-mono">
            ${{ (rentRollData?.aging.days30 ?? 3250).toLocaleString(undefined, { minimumFractionDigits: 2 }) }}
          </div>
          <p class="text-xs text-amber-700 mt-1">1st late notice dispatched</p>
        </CardContent>
      </Card>

      <Card class="border-orange-200 bg-orange-50/30">
        <CardHeader class="pb-2">
          <CardTitle class="text-xs font-semibold uppercase text-orange-800">61-90 Days Overdue</CardTitle>
        </CardHeader>
        <CardContent>
          <div class="text-2xl font-bold text-orange-900 font-mono">
            ${{ (rentRollData?.aging.days60 ?? 1450).toLocaleString(undefined, { minimumFractionDigits: 2 }) }}
          </div>
          <p class="text-xs text-orange-700 mt-1">2nd notice / payment arrangement</p>
        </CardContent>
      </Card>

      <Card class="border-rose-200 bg-rose-50/30">
        <CardHeader class="pb-2">
          <CardTitle class="text-xs font-semibold uppercase text-rose-800">90+ Days Delinquent</CardTitle>
        </CardHeader>
        <CardContent>
          <div class="text-2xl font-bold text-rose-900 font-mono">
            ${{ (rentRollData?.aging.days90Plus ?? 820).toLocaleString(undefined, { minimumFractionDigits: 2 }) }}
          </div>
          <p class="text-xs text-rose-700 mt-1">Legal notice / collection escalation</p>
        </CardContent>
      </Card>
    </div>

    <!-- Receivables Table -->
    <Card>
      <CardHeader class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4">
        <div>
          <CardTitle class="text-base font-semibold text-slate-900">Accounts Receivable Ledger</CardTitle>
          <p class="text-xs text-slate-500 mt-0.5">Rent charges, deposits, and tenant fees</p>
        </div>

        <div class="flex items-center space-x-3">
          <div class="relative w-56">
            <Search class="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <Input
              v-model="tenantSearch"
              placeholder="Search tenant or unit..."
              class="pl-8 text-xs h-8"
            />
          </div>

          <!-- Status Filters -->
          <div class="flex items-center space-x-1 border border-slate-200 rounded-lg p-0.5 text-xs bg-slate-50">
            <button
              v-for="st in ['ALL', 'OPEN', 'PARTIAL', 'PAID']"
              :key="st"
              type="button"
              @click="filterStatus = st as any"
              :class="[
                'px-2 py-1 rounded-md font-medium',
                filterStatus === st ? 'bg-white shadow-xs text-indigo-700 font-semibold' : 'text-slate-600'
              ]"
            >
              {{ st }}
            </button>
          </div>
        </div>
      </CardHeader>

      <CardContent class="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Invoice #</TableHead>
              <TableHead>Due Date</TableHead>
              <TableHead>Property / Unit</TableHead>
              <TableHead>Tenant</TableHead>
              <TableHead>Charge Type</TableHead>
              <TableHead class="text-right">Charge Amount</TableHead>
              <TableHead class="text-right">Amount Paid</TableHead>
              <TableHead class="text-right">Balance Due</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow
              v-for="item in (rentRollData?.receivables || []).filter(r =>
                (filterStatus === 'ALL' || r.status === filterStatus) &&
                (!tenantSearch || r.tenantName.toLowerCase().includes(tenantSearch.toLowerCase()) || r.unitNumber.includes(tenantSearch))
              )"
              :key="item.arId"
            >
              <TableCell class="font-mono text-xs text-slate-500">#{{ item.arId }}</TableCell>
              <TableCell class="text-xs">{{ item.dueDate }}</TableCell>
              <TableCell class="font-medium text-slate-800">
                {{ item.propertyName }} ({{ item.unitNumber }})
              </TableCell>
              <TableCell>{{ item.tenantName }}</TableCell>
              <TableCell>
                <Badge variant="secondary" class="text-[11px]">{{ item.chargeType }}</Badge>
              </TableCell>
              <TableCell class="text-right font-mono font-medium">${{ item.amount.toFixed(2) }}</TableCell>
              <TableCell class="text-right font-mono text-emerald-600">${{ item.amountPaid.toFixed(2) }}</TableCell>
              <TableCell class="text-right font-mono font-bold" :class="item.balance > 0 ? 'text-rose-600' : 'text-slate-500'">
                ${{ item.balance.toFixed(2) }}
              </TableCell>
              <TableCell>
                <Badge :variant="item.status === 'PAID' ? 'success' : item.status === 'PARTIAL' ? 'warning' : 'destructive'">
                  {{ item.status }}
                </Badge>
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  </div>
</template>
