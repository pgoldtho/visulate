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
  const config = useRuntimeConfig()
  const backendUrl = config.apiBackendUrl || 'http://localhost:4004'

  let aging = {
    current: 0,
    days30: 0,
    days60: 0,
    days90Plus: 0,
    totalOutstanding: 0,
  }
  let receivables: any[] = []

  try {
    const res = await fetch(`${backendUrl}/api/v1/billing/ar/aging?businessId=${businessId}`)
    if (res.ok) {
      const data = await res.json()
      if (data.buckets) {
        aging = {
          current: Number(data.buckets.current || 0),
          days30: Number(data.buckets.days30 || 0),
          days60: Number(data.buckets.days60 || 0),
          days90Plus: Number(data.buckets.days90Plus || 0),
          totalOutstanding: Number(data.buckets.totalOutstanding || 0),
        }
      }
      if (Array.isArray(data.items)) {
        receivables = data.items.map((item: any) => ({
          arId: Number(item.arId),
          invoiceDate: item.invoiceDate,
          dueDate: item.dueDate,
          propertyName: item.propertyName || 'Property',
          unitNumber: item.unitNumber || '',
          tenantName: item.tenantName || 'Tenant',
          chargeType: item.chargeType || 'RENT',
          amount: Number(item.amount || 0),
          amountPaid: Number(item.amountPaid || 0),
          balance: Number(item.balance || 0),
          status: item.status || 'OPEN',
        }))
      }
    }
  } catch (err) {
    console.warn('[billing/rent-roll] Failed to fetch AR aging from backend:', err)
  }

  return {
    aging,
    receivables,
  }
})
