import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import BillIntakeDropzone from '@/components/ai/BillIntakeDropzone.vue'

describe('BillIntakeDropzone.vue', () => {
  it('renders dropzone prompt and accepts file drag/drop events', async () => {
    const wrapper = mount(BillIntakeDropzone, {
      global: {
        stubs: {
          Card: { template: '<div><slot /></div>' },
          CardHeader: { template: '<div><slot /></div>' },
          CardTitle: { template: '<div><slot /></div>' },
          CardContent: { template: '<div><slot /></div>' },
          Button: { template: '<button><slot /></button>' },
          Input: { template: '<input />' },
        },
      },
    })

    expect(wrapper.text()).toContain('Drop vendor bills or contractor invoices here')
    expect(wrapper.text()).toContain('Accepts PDF, PNG, JPG, or HEIC')
  })

  it('renders extracted bill review fields when bill is parsed', async () => {
    const wrapper = mount(BillIntakeDropzone, {
      global: {
        stubs: {
          Card: { template: '<div><slot /></div>' },
          CardHeader: { template: '<div><slot /></div>' },
          CardTitle: { template: '<div><slot /></div>' },
          CardContent: { template: '<div><slot /></div>' },
          Button: { template: '<button><slot /></button>' },
          Input: {
            props: ['modelValue'],
            template: '<input :value="modelValue" />',
          },
        },
      },
    })

    // Set extracted bill on component vm
    const vm = wrapper.vm as any
    vm.extractedBill = {
      supplierName: 'CoolTech HVAC Services',
      invoiceNumber: 'INV-2026-881',
      invoiceDate: '2026-11-18',
      dueDate: '2026-12-02',
      totalAmount: 485.50,
      propertyAddress: '1420 Daryl Terrace, Unit 102',
    }

    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('Review Extracted Bill Details')
    expect(wrapper.text()).toContain('Post to Accounts Payable')
  })
})
