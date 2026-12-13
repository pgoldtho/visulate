import { defineEventHandler, getQuery } from 'h3'
import { useRuntimeConfig } from '#imports'

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig()
  const backendUrl = config.apiBackendUrl || 'http://localhost:4004'
  const query = getQuery(event)

  try {
    const roleParam = query.role ? `?role=${encodeURIComponent(String(query.role))}` : ''
    const response = await fetch(`${backendUrl}/api/v1/navigation/tabs${roleParam}`)
    if (!response.ok) {
      throw new Error(`Backend API returned HTTP ${response.status}`)
    }
    return await response.json()
  } catch (err: any) {
    console.error('[api/navigation/tabs] Error fetching navigation tabs from backend:', err?.message)
    return [
      {
        tabName: 'property',
        tabTitle: 'Property',
        parentTab: null,
        displaySeq: 10,
        tabHref: '/properties',
        subtabs: [
          { tabName: 'property_details', tabTitle: 'Properties', parentTab: 'property', displaySeq: 10, tabHref: '/properties' },
          { tabName: 'property_units', tabTitle: 'Units', parentTab: 'property', displaySeq: 20, tabHref: '/properties' },
          { tabName: 'property_expenses', tabTitle: 'Expenses', parentTab: 'property', displaySeq: 30, tabHref: '/properties' },
        ],
      },
      {
        tabName: 'financials',
        tabTitle: 'Financials',
        parentTab: null,
        displaySeq: 20,
        tabHref: '/billing',
        subtabs: [
          { tabName: 'fin_billing', tabTitle: 'Billing & AR', parentTab: 'financials', displaySeq: 10, tabHref: '/billing' },
          { tabName: 'fin_trial_balance', tabTitle: 'Trial Balance', parentTab: 'financials', displaySeq: 20, tabHref: '/accounting/trial-balance' },
        ],
      },
      {
        tabName: 'ai_copilot',
        tabTitle: 'AI Copilot',
        parentTab: null,
        displaySeq: 30,
        tabHref: '/ai-assistant',
        subtabs: [
          { tabName: 'ai_intake', tabTitle: 'Document Intake', parentTab: 'ai_copilot', displaySeq: 10, tabHref: '/ai-assistant' },
        ],
      },
    ]
  }
})
