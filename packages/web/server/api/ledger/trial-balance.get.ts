import { createError, defineEventHandler, getQuery } from 'h3'
import { useRuntimeConfig } from '#imports'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  if (!query.businessId) {
    throw createError({
      statusCode: 400,
      statusMessage: 'businessId parameter is required. Please select a portfolio.',
    })
  }
  const businessId = String(query.businessId)
  const period = (query.period as string) || undefined
  const config = useRuntimeConfig()
  const backendUrl = config.apiBackendUrl || 'http://localhost:4004'

  try {
    const params = new URLSearchParams()
    params.append('businessId', businessId)
    if (period) {
      params.append('periodMonth', period)
    }

    const response = await fetch(`${backendUrl}/api/v1/ledger/trial-balance?${params.toString()}`)
    if (!response.ok) {
      throw new Error(`Backend API returned HTTP ${response.status}`)
    }

    const data = await response.json()
    const accounts = Array.isArray(data.accounts) ? data.accounts.map((a: any) => ({
      accountCode: a.accountNumber || a.account_number || String(a.accountId || a.account_id),
      accountName: a.accountName || a.account_name,
      accountType: a.accountType || a.account_type,
      debit: Number(a.debit ?? a.total_debit ?? 0),
      credit: Number(a.credit ?? a.total_credit ?? 0),
    })) : []

    const totalDebit = Number(data.totalDebits ?? data.totalDebit ?? accounts.reduce((sum: number, a: any) => sum + a.debit, 0))
    const totalCredit = Number(data.totalCredits ?? data.totalCredit ?? accounts.reduce((sum: number, a: any) => sum + a.credit, 0))
    const isBalanced = data.isBalanced ?? (Math.abs(totalDebit - totalCredit) < 0.01)

    return {
      period: data.periodMonth || period || 'All Time',
      accounts,
      totalDebit,
      totalCredit,
      isBalanced,
    }
  } catch (err: any) {
    console.error('[api/ledger/trial-balance] Error fetching trial balance from backend:', err?.message)
    return {
      period: period || 'All Time',
      accounts: [],
      totalDebit: 0,
      totalCredit: 0,
      isBalanced: true,
    }
  }
})

