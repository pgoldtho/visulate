<script setup lang="ts">
import { ref } from 'vue'
import { useAsyncData } from '#imports'
import { usePropertiesStore } from '@/stores/properties'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { CheckCircle2, AlertTriangle, RefreshCw } from 'lucide-vue-next'

export interface TrialBalanceRow {
  accountCode: string
  accountName: string
  accountType: 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE'
  debit: number
  credit: number
}

export interface TrialBalanceResponse {
  accounts: TrialBalanceRow[]
  totalDebit: number
  totalCredit: number
  isBalanced: boolean
  period: string
}

const propertiesStore = usePropertiesStore()
const selectedPeriod = ref('2026-11')

if (propertiesStore.businessUnits.length === 0) {
  await propertiesStore.fetchBusinessUnits()
}

const { data, pending, refresh } = await useAsyncData<TrialBalanceResponse | null>(
  'trial-balance',
  async () => {
    if (!propertiesStore.selectedBusinessUnitId) return null
    return $fetch<TrialBalanceResponse>('/api/ledger/trial-balance', {
      params: {
        businessId: propertiesStore.selectedBusinessUnitId,
        period: selectedPeriod.value,
      },
    })
  },
  { watch: [() => propertiesStore.selectedBusinessUnitId, selectedPeriod] }
)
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
        <span class="text-sm font-medium">Please select a portfolio from the dropdown above to view the General Ledger Trial Balance.</span>
      </div>
    </div>

    <!-- Header -->
    <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div>
        <h1 class="text-3xl font-bold tracking-tight text-slate-900">General Ledger Trial Balance</h1>
        <p class="text-sm text-slate-500 mt-1">
          Verify mathematical debit/credit balance parity across all chart-of-accounts.
        </p>
      </div>

      <div class="flex items-center space-x-3">
        <input
          type="month"
          v-model="selectedPeriod"
          class="border border-slate-300 rounded-lg px-3 py-1.5 text-sm bg-white shadow-xs focus:ring-2 focus:ring-indigo-500"
          @change="refresh()"
        />
        <Button variant="outline" @click="refresh()" class="flex items-center space-x-1.5">
          <RefreshCw class="h-3.5 w-3.5" :class="{ 'animate-spin': pending }" />
          <span>Recalculate</span>
        </Button>
      </div>
    </div>

    <!-- Parity Indicator Banner -->
    <div
      v-if="data"
      :class="[
        'p-5 rounded-xl flex flex-col sm:flex-row sm:items-center sm:justify-between border gap-3',
        data.isBalanced
          ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
          : 'bg-rose-50 border-rose-200 text-rose-950'
      ]"
    >
      <div class="flex items-center space-x-3">
        <CheckCircle2 v-if="data.isBalanced" class="h-6 w-6 text-emerald-600 shrink-0" />
        <AlertTriangle v-else class="h-6 w-6 text-rose-600 shrink-0" />
        <div>
          <span class="font-bold text-base block">
            {{ data.isBalanced ? '✓ General Ledger in Balance (Zero Variance)' : '⚠ Imbalance Detected Across Accounts' }}
          </span>
          <span class="text-xs opacity-80">
            Total Debits: ${{ data.totalDebit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }}
            &bull;
            Total Credits: ${{ data.totalCredit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }}
          </span>
        </div>
      </div>
      <div class="text-sm font-mono font-semibold px-3 py-1.5 rounded-lg bg-white/70 border border-current/20">
        Variance: ${{ Math.abs(data.totalDebit - data.totalCredit).toFixed(2) }}
      </div>
    </div>

    <!-- Trial Balance Table -->
    <Card>
      <CardContent class="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead class="w-32">Account Code</TableHead>
              <TableHead>Account Name</TableHead>
              <TableHead class="w-32">Type</TableHead>
              <TableHead class="text-right w-40">Debit ($)</TableHead>
              <TableHead class="text-right w-40">Credit ($)</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow v-for="acc in data?.accounts" :key="acc.accountCode">
              <TableCell class="font-mono text-xs font-semibold text-slate-700">
                {{ acc.accountCode }}
              </TableCell>
              <TableCell class="font-medium text-slate-900">
                {{ acc.accountName }}
              </TableCell>
              <TableCell>
                <Badge
                  :variant="
                    acc.accountType === 'ASSET'
                      ? 'default'
                      : acc.accountType === 'LIABILITY'
                      ? 'secondary'
                      : acc.accountType === 'REVENUE'
                      ? 'success'
                      : 'warning'
                  "
                  class="font-mono text-[11px]"
                >
                  {{ acc.accountType }}
                </Badge>
              </TableCell>
              <TableCell class="text-right font-mono text-sm">
                {{ acc.debit > 0 ? acc.debit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—' }}
              </TableCell>
              <TableCell class="text-right font-mono text-sm">
                {{ acc.credit > 0 ? acc.credit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—' }}
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>

        <!-- Table Footer Totals -->
        <div v-if="data" class="flex items-center justify-between p-4 bg-slate-50 border-t border-slate-200 font-semibold text-sm">
          <span>Net Ledger Totals:</span>
          <div class="flex space-x-12 font-mono">
            <span>Debits: ${{ data.totalDebit.toLocaleString(undefined, { minimumFractionDigits: 2 }) }}</span>
            <span>Credits: ${{ data.totalCredit.toLocaleString(undefined, { minimumFractionDigits: 2 }) }}</span>
          </div>
        </div>
      </CardContent>
    </Card>
  </div>
</template>
