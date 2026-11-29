<script setup lang="ts">
import { ref } from 'vue'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  UploadCloud,
  CheckCircle2,
  AlertCircle,
  FileText,
  Loader2,
} from 'lucide-vue-next'

export interface ExtractedBill {
  supplierName: string
  invoiceNumber: string
  invoiceDate: string
  dueDate: string
  totalAmount: number
  propertyAddress: string
  matchedSupplierId?: number
  matchedPropertyId?: number
}

const isDragging = ref(false)
const isAnalyzing = ref(false)
const extractedBill = ref<ExtractedBill | null>(null)
const postSuccess = ref(false)
const errorMessage = ref<string | null>(null)

async function handleFileUpload(file: File) {
  if (!file) return
  isAnalyzing.value = true
  errorMessage.value = null
  postSuccess.value = false

  const formData = new FormData()
  formData.append('document', file)

  try {
    const res = await $fetch<ExtractedBill>('/api/ai/document-intake/ocr', {
      method: 'POST',
      body: formData,
    })
    extractedBill.value = res
  } catch (err: any) {
    errorMessage.value = err?.data?.statusMessage || 'OCR bill extraction failed. Please try a cleaner PDF or image.'
  } finally {
    isAnalyzing.value = false
  }
}

function onDrop(e: DragEvent) {
  isDragging.value = false
  if (e.dataTransfer?.files?.length) {
    handleFileUpload(e.dataTransfer.files[0])
  }
}

async function postToAccountsPayable() {
  if (!extractedBill.value) return
  try {
    await $fetch('/api/billing/ap-bills', {
      method: 'POST',
      body: extractedBill.value,
    })
    postSuccess.value = true
    setTimeout(() => {
      extractedBill.value = null
      postSuccess.value = false
    }, 2000)
  } catch (err: any) {
    errorMessage.value = err?.data?.statusMessage || 'Failed to post bill to Accounts Payable.'
  }
}
</script>

<template>
  <div class="space-y-6">
    <!-- Dropzone Area -->
    <div
      @dragover.prevent="isDragging = true"
      @dragleave.prevent="isDragging = false"
      @drop.prevent="onDrop"
      :class="[
        'border-2 border-dashed rounded-xl p-8 text-center transition-all cursor-pointer bg-white',
        isDragging
          ? 'border-indigo-500 bg-indigo-50/50 shadow-inner'
          : 'border-slate-300 hover:border-indigo-400 hover:bg-slate-50/50'
      ]"
    >
      <input
        type="file"
        class="hidden"
        id="bill-upload"
        accept="image/*,application/pdf"
        @change="(e: any) => handleFileUpload(e.target.files[0])"
      />
      <label for="bill-upload" class="cursor-pointer space-y-2 block">
        <UploadCloud class="mx-auto h-10 w-10 text-indigo-500" />
        <div class="text-sm font-semibold text-slate-800">
          Drop vendor bills or contractor invoices here, or
          <span class="text-indigo-600 underline">browse</span>
        </div>
        <p class="text-xs text-slate-500">
          Accepts PDF, PNG, JPG, or HEIC (OCR extracts vendor, dates, and amounts automatically)
        </p>
      </label>
    </div>

    <!-- Extraction Loading State -->
    <div
      v-if="isAnalyzing"
      class="p-6 rounded-xl border border-indigo-100 bg-indigo-50/60 text-center space-y-2"
    >
      <Loader2 class="animate-spin inline-block h-6 w-6 text-indigo-600" />
      <p class="text-sm font-medium text-indigo-900">
        Extracting vendor, invoice number, line items, and totals via Multimodal OCR...
      </p>
    </div>

    <!-- Error message -->
    <div
      v-if="errorMessage"
      class="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-center space-x-2"
    >
      <AlertCircle class="h-4 w-4 shrink-0 text-rose-600" />
      <span>{{ errorMessage }}</span>
    </div>

    <!-- Success banner -->
    <div
      v-if="postSuccess"
      class="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center space-x-2"
    >
      <CheckCircle2 class="h-4 w-4 shrink-0 text-emerald-600" />
      <span>Invoice posted to Accounts Payable and matched to vendor records!</span>
    </div>

    <!-- Parsed Bill Review Form -->
    <Card v-if="extractedBill" class="border-indigo-200 shadow-md">
      <CardHeader class="pb-3 border-b border-slate-100">
        <CardTitle class="text-base flex items-center text-slate-900">
          <FileText class="mr-2 h-5 w-5 text-indigo-600" />
          Review Extracted Bill Details
        </CardTitle>
      </CardHeader>
      <CardContent class="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4">
        <div>
          <label class="text-xs font-semibold text-slate-500 uppercase tracking-wider">
            Supplier / Vendor Name
          </label>
          <Input v-model="extractedBill.supplierName" class="mt-1" />
        </div>
        <div>
          <label class="text-xs font-semibold text-slate-500 uppercase tracking-wider">
            Invoice Number
          </label>
          <Input v-model="extractedBill.invoiceNumber" class="mt-1" />
        </div>
        <div>
          <label class="text-xs font-semibold text-slate-500 uppercase tracking-wider">
            Invoice Date
          </label>
          <Input type="date" v-model="extractedBill.invoiceDate" class="mt-1" />
        </div>
        <div>
          <label class="text-xs font-semibold text-slate-500 uppercase tracking-wider">
            Due Date
          </label>
          <Input type="date" v-model="extractedBill.dueDate" class="mt-1" />
        </div>
        <div>
          <label class="text-xs font-semibold text-slate-500 uppercase tracking-wider">
            Property Address
          </label>
          <Input v-model="extractedBill.propertyAddress" class="mt-1" />
        </div>
        <div>
          <label class="text-xs font-semibold text-slate-500 uppercase tracking-wider">
            Total Amount ($)
          </label>
          <Input
            type="number"
            step="0.01"
            v-model="extractedBill.totalAmount"
            class="mt-1 font-mono text-emerald-700 font-semibold"
          />
        </div>
        <div class="md:col-span-2 pt-3 flex justify-end space-x-2 border-t border-slate-100">
          <Button variant="outline" @click="extractedBill = null">Discard</Button>
          <Button
            @click="postToAccountsPayable()"
            class="bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            Post to Accounts Payable
          </Button>
        </div>
      </CardContent>
    </Card>
  </div>
</template>
