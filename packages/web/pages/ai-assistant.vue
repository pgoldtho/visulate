<script setup lang="ts">
import { ref } from 'vue'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import BillIntakeDropzone from '@/components/ai/BillIntakeDropzone.vue'
import { useCopilotStore } from '@/stores/copilot'
import {
  Sparkles,
  FileText,
  UploadCloud,
  CheckCircle2,
  RefreshCw,
} from 'lucide-vue-next'

const copilotStore = useCopilotStore()
const activeTab = ref<'copilot' | 'ocr' | 'yardi'>('copilot')
</script>

<template>
  <div class="space-y-6">
    <!-- Header -->
    <div class="border-b border-slate-200 pb-5">
      <h1 class="text-3xl font-bold tracking-tight text-slate-900 flex items-center space-x-2">
        <Sparkles class="h-7 w-7 text-indigo-600" />
        <span>AI Intelligence Hub</span>
      </h1>
      <p class="text-sm text-slate-500 mt-1">
        Natural language transaction logging, multimodal vendor bill OCR extraction, and Yardi historical backfill.
      </p>
    </div>

    <!-- Navigation Tabs -->
    <div class="flex space-x-4 border-b border-slate-200">
      <button
        type="button"
        @click="activeTab = 'copilot'"
        :class="[
          'pb-3 font-medium text-sm border-b-2 transition-colors',
          activeTab === 'copilot' ? 'border-indigo-600 text-indigo-600 font-semibold' : 'border-transparent text-slate-500'
        ]"
      >
        Natural Language Copilot
      </button>
      <button
        type="button"
        @click="activeTab = 'ocr'"
        :class="[
          'pb-3 font-medium text-sm border-b-2 transition-colors',
          activeTab === 'ocr' ? 'border-indigo-600 text-indigo-600 font-semibold' : 'border-transparent text-slate-500'
        ]"
      >
        Multimodal Bill OCR Intake
      </button>
      <button
        type="button"
        @click="activeTab = 'yardi'"
        :class="[
          'pb-3 font-medium text-sm border-b-2 transition-colors',
          activeTab === 'yardi' ? 'border-indigo-600 text-indigo-600 font-semibold' : 'border-transparent text-slate-500'
        ]"
      >
        Yardi 2026–2027 Backfill Parser
      </button>
    </div>

    <!-- TAB 1: Copilot -->
    <div v-if="activeTab === 'copilot'" class="space-y-4">
      <Card class="p-6">
        <h3 class="font-bold text-lg text-slate-900 mb-2">Natural Language Transaction Assistant</h3>
        <p class="text-sm text-slate-600 mb-6">
          Record tenant payments, late fees, or maintenance disbursements by simply describing them in conversation.
        </p>

        <Button
          @click="copilotStore.openModal()"
          class="bg-indigo-600 hover:bg-indigo-700 text-white flex items-center space-x-2"
        >
          <Sparkles class="h-4 w-4" />
          <span>Open Interactive Copilot</span>
        </Button>
      </Card>
    </div>

    <!-- TAB 2: OCR -->
    <div v-if="activeTab === 'ocr'" class="space-y-4">
      <BillIntakeDropzone />
    </div>

    <!-- TAB 3: Yardi Backfill -->
    <div v-if="activeTab === 'yardi'" class="space-y-4">
      <Card class="p-6">
        <h3 class="font-bold text-lg text-slate-900 mb-2">Yardi Historical Interim Data Importer</h3>
        <p class="text-sm text-slate-600 mb-4">
          The property management organization ran on Yardi during 2026–2027. Use this module to ingest Yardi Rent Roll and Trial Balance CSV files to backfill PostgreSQL tables with zero duplicate transactions.
        </p>
        <div class="p-4 rounded-lg bg-slate-50 border border-slate-200 text-sm space-y-2">
          <div class="font-semibold text-slate-800">Supported Interim Data Types:</div>
          <ul class="list-disc list-inside text-xs text-slate-600 space-y-1">
            <li>Monthly Rent Roll CSVs (allocates payments to <code>rnt_accounts_receivable</code>)</li>
            <li>Vendor Disbursements CSVs (creates bills in <code>rnt_accounts_payable</code>)</li>
            <li>Trial Balance Reconciliation Ledgers (posts to <code>rnt_ledger_entries</code>)</li>
          </ul>
        </div>
      </Card>
    </div>
  </div>
</template>
