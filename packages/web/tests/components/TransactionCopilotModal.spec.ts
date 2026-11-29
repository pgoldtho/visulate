import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import TransactionCopilotModal from '@/components/ai/TransactionCopilotModal.vue'
import { useCopilotStore } from '@/stores/copilot'

describe('TransactionCopilotModal.vue', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('is closed by default and opens via store', async () => {
    const copilotStore = useCopilotStore()
    expect(copilotStore.isOpen).toBe(false)

    const wrapper = mount(TransactionCopilotModal, {
      global: {
        stubs: {
          Dialog: {
            props: ['open'],
            template: '<div v-if="open" class="dialog-mock"><slot /></div>',
          },
          DialogContent: { template: '<div><slot /></div>' },
          DialogHeader: { template: '<div><slot /></div>' },
          DialogTitle: { template: '<div><slot /></div>' },
          DialogDescription: { template: '<div><slot /></div>' },
          DialogFooter: { template: '<div><slot /></div>' },
          Button: { template: '<button><slot /></button>' },
          Input: {
            props: ['modelValue'],
            emits: ['update:modelValue'],
            template: '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
          },
          Badge: { template: '<span><slot /></span>' },
        },
      },
    })

    expect(wrapper.find('.dialog-mock').exists()).toBe(false)

    copilotStore.openModal('Daryl Terrace paid their rent')
    await wrapper.vm.$nextTick()

    expect(wrapper.find('.dialog-mock').exists()).toBe(true)
    expect(copilotStore.promptText).toBe('Daryl Terrace paid their rent')
  })

  it('renders parsed transaction details card when result is present', async () => {
    const copilotStore = useCopilotStore()
    copilotStore.openModal()
    copilotStore.parsedResult = {
      propertyId: 1,
      propertyName: 'Daryl Terrace Apartments',
      unitName: 'Unit 104',
      tenantId: 104,
      tenantName: 'Sarah Jenkins',
      paymentDate: '2026-11-23',
      amount: 1850.00,
      paymentTypeId: 1,
      confidence: 0.94,
    }

    const wrapper = mount(TransactionCopilotModal, {
      global: {
        stubs: {
          Dialog: {
            props: ['open'],
            template: '<div v-if="open"><slot /></div>',
          },
          DialogContent: { template: '<div><slot /></div>' },
          DialogHeader: { template: '<div><slot /></div>' },
          DialogTitle: { template: '<div><slot /></div>' },
          DialogDescription: { template: '<div><slot /></div>' },
          DialogFooter: { template: '<div><slot /></div>' },
          Button: { template: '<button><slot /></button>' },
          Input: { template: '<input />' },
          Badge: { template: '<span><slot /></span>' },
        },
      },
    })

    const text = wrapper.text()
    expect(text).toContain('Daryl Terrace Apartments')
    expect(text).toContain('Sarah Jenkins')
    expect(text).toContain('Unit 104')
    expect(text).toContain('1,850.00')
    expect(text).toContain('94% Confidence')
  })
})
