<script setup lang="ts">
import { useCopilotStore } from '@/stores/copilot'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import {
  Sparkles,
  Check,
  AlertCircle,
  CheckCircle2,
  Calendar,
  Building,
  User,
  DollarSign,
} from 'lucide-vue-next'

const copilot = useCopilotStore()

defineExpose({
  open: () => copilot.openModal(),
  close: () => copilot.closeModal(),
})
</script>

<template>
  <Dialog :open="copilot.isOpen" @update:open="(val: boolean) => !val && copilot.closeModal()">
    <DialogContent class="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle class="flex items-center space-x-2 text-indigo-700">
          <Sparkles class="h-5 w-5 text-indigo-600" />
          <span>AI Transaction Copilot</span>
        </DialogTitle>
        <DialogDescription>
          Type naturally in plain English to record rent payments, utility charges, or invoices.
        </DialogDescription>
      </DialogHeader>

      <div class="space-y-4 py-3">
        <!-- Input row -->
        <div class="flex space-x-2">
          <Input
            v-model="copilot.promptText"
            placeholder="e.g. Daryl Terrace paid their rent on the 23rd"
            @keydown.enter.prevent="copilot.parsePrompt()"
            :disabled="copilot.isParsing || copilot.isPosting"
            class="flex-1"
          />
          <Button
            @click="copilot.parsePrompt()"
            :disabled="copilot.isParsing || !copilot.promptText.trim()"
            class="bg-indigo-600 hover:bg-indigo-700 text-white min-w-[5rem]"
          >
            <span v-if="copilot.isParsing">Parsing...</span>
            <span v-else>Parse</span>
          </Button>
        </div>

        <!-- Sample prompts pills -->
        <div class="flex flex-wrap gap-1.5 text-xs text-slate-500">
          <span class="py-0.5">Try:</span>
          <button
            type="button"
            class="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 transition text-slate-700"
            @click="copilot.promptText = 'Daryl Terrace paid their rent on the 23rd'; copilot.parsePrompt()"
          >
            "Daryl Terrace paid their rent on the 23rd"
          </button>
          <button
            type="button"
            class="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 transition text-slate-700"
            @click="copilot.promptText = 'Ocean View Apt 4B paid $1,450 check #8841 yesterday'; copilot.parsePrompt()"
          >
            "Ocean View Apt 4B paid $1,450"
          </button>
        </div>

        <!-- Feedback message -->
        <div
          v-if="copilot.feedbackMessage"
          :class="[
            'p-3 rounded-lg text-sm flex items-center space-x-2',
            copilot.feedbackMessage.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-rose-50 text-rose-800 border border-rose-200'
          ]"
        >
          <CheckCircle2 v-if="copilot.feedbackMessage.type === 'success'" class="h-4 w-4 shrink-0 text-emerald-600" />
          <AlertCircle v-else class="h-4 w-4 shrink-0 text-rose-600" />
          <span>{{ copilot.feedbackMessage.text }}</span>
        </div>

        <!-- Parsed Result Card -->
        <div v-if="copilot.parsedResult" class="p-4 rounded-xl border border-indigo-100 bg-indigo-50/40 space-y-3">
          <div class="flex items-center justify-between border-b border-indigo-100 pb-2">
            <span class="text-xs font-semibold uppercase tracking-wider text-indigo-900">
              Proposed Transaction
            </span>
            <Badge :variant="copilot.parsedResult.confidence >= 0.85 ? 'default' : 'secondary'">
              {{ Math.round(copilot.parsedResult.confidence * 100) }}% Confidence
            </Badge>
          </div>

          <div class="grid grid-cols-2 gap-3 text-sm">
            <div class="space-y-0.5">
              <div class="flex items-center text-xs text-slate-500 space-x-1">
                <Building class="h-3.5 w-3.5 text-slate-400" />
                <span>Property / Unit</span>
              </div>
              <p class="font-medium text-slate-900">
                {{ copilot.parsedResult.propertyName }}
                <span class="text-slate-500 font-normal">({{ copilot.parsedResult.unitName }})</span>
              </p>
            </div>

            <div class="space-y-0.5">
              <div class="flex items-center text-xs text-slate-500 space-x-1">
                <User class="h-3.5 w-3.5 text-slate-400" />
                <span>Tenant</span>
              </div>
              <p class="font-medium text-slate-900">{{ copilot.parsedResult.tenantName }}</p>
            </div>

            <div class="space-y-0.5">
              <div class="flex items-center text-xs text-slate-500 space-x-1">
                <Calendar class="h-3.5 w-3.5 text-slate-400" />
                <span>Payment Date</span>
              </div>
              <p class="font-medium text-slate-900">{{ copilot.parsedResult.paymentDate }}</p>
            </div>

            <div class="space-y-0.5">
              <div class="flex items-center text-xs text-slate-500 space-x-1">
                <DollarSign class="h-3.5 w-3.5 text-slate-400" />
                <span>Amount</span>
              </div>
              <p class="font-semibold text-emerald-700 font-mono text-base">
                ${{ copilot.parsedResult.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }}
              </p>
            </div>
          </div>
        </div>
      </div>

      <DialogFooter>
        <Button variant="ghost" @click="copilot.closeModal()">Cancel</Button>
        <Button
          v-if="copilot.parsedResult"
          @click="copilot.confirmAndPost()"
          :disabled="copilot.isPosting"
          class="bg-emerald-600 hover:bg-emerald-700 text-white"
        >
          <Check class="mr-1.5 h-4 w-4" />
          <span>{{ copilot.isPosting ? 'Posting to Ledger...' : 'Confirm & Post to Ledger' }}</span>
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
