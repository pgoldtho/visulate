import { defineStore } from 'pinia'

export interface ParsedTransaction {
  propertyId: number
  propertyName: string
  unitName: string
  tenantId: number
  tenantName: string
  paymentDate: string
  amount: number
  paymentTypeId: number
  confidence: number
}

export const useCopilotStore = defineStore('copilot', {
  state: () => ({
    isOpen: false,
    promptText: '',
    isParsing: false,
    isPosting: false,
    parsedResult: null as ParsedTransaction | null,
    recentHistory: [] as Array<{ prompt: string; timestamp: string; status: 'posted' | 'discarded' }>,
    feedbackMessage: null as { type: 'success' | 'error'; text: string } | null,
  }),

  actions: {
    openModal(prefillPrompt = '') {
      this.isOpen = true
      if (prefillPrompt) {
        this.promptText = prefillPrompt
      }
    },

    closeModal() {
      this.isOpen = false
      this.parsedResult = null
      this.feedbackMessage = null
    },

    async parsePrompt() {
      if (!this.promptText.trim()) return
      this.isParsing = true
      this.feedbackMessage = null
      try {
        const res = await $fetch<ParsedTransaction>('/api/ai/transaction-copilot/parse', {
          method: 'POST',
          body: { prompt: this.promptText },
        })
        this.parsedResult = res
      } catch (err: any) {
        this.feedbackMessage = {
          type: 'error',
          text: err?.data?.statusMessage || 'Failed to parse natural language prompt',
        }
      } finally {
        this.isParsing = false
      }
    },

    async confirmAndPost() {
      if (!this.parsedResult) return
      this.isPosting = true
      this.feedbackMessage = null
      try {
        await $fetch('/api/payments/allocate', {
          method: 'POST',
          body: {
            tenantId: this.parsedResult.tenantId,
            paymentDate: this.parsedResult.paymentDate,
            amount: this.parsedResult.amount,
            paymentTypeId: this.parsedResult.paymentTypeId,
            memo: `Logged via Copilot: "${this.promptText}"`,
          },
        })

        this.recentHistory.unshift({
          prompt: this.promptText,
          timestamp: new Date().toISOString(),
          status: 'posted',
        })

        this.feedbackMessage = {
          type: 'success',
          text: 'Payment allocated and posted to General Ledger successfully.',
        }

        setTimeout(() => {
          this.closeModal()
        }, 1200)
      } catch (err: any) {
        this.feedbackMessage = {
          type: 'error',
          text: err?.data?.statusMessage || 'Failed to post transaction to ledger',
        }
      } finally {
        this.isPosting = false
      }
    },
  },
})
