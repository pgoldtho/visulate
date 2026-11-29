import { createError, defineEventHandler, getQuery } from 'h3'
import { useRuntimeConfig } from '#imports'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  if (!query.businessUnitId) {
    throw createError({
      statusCode: 400,
      statusMessage: 'businessUnitId parameter is required. Please select a portfolio.',
    })
  }
  const businessUnitId = Number(query.businessUnitId)
  const config = useRuntimeConfig()
  const backendUrl = config.apiBackendUrl || 'http://localhost:4004'

  let totalProperties = 0
  let totalUnits = 0
  let occupiedUnits = 0
  let occupancyRate = 0
  let monthlyGrossRent = 0
  let totalArOutstanding = 0
  let delinquentAccountsCount = 0

  try {
    const propRes = await fetch(`${backendUrl}/api/v1/properties?businessId=${businessUnitId}`)
    if (propRes.ok) {
      const data = await propRes.json()
      const list = Array.isArray(data) ? data : (data.properties || [])
      totalProperties = data.total ?? list.length
      totalUnits = list.reduce((sum: number, p: any) => sum + Number(p.unitCount ?? p.units ?? 0), 0)
      occupiedUnits = list.reduce((sum: number, p: any) => sum + Number(p.occupiedUnits ?? 0), 0)
      occupancyRate = totalUnits > 0 ? Math.round((occupiedUnits / totalUnits) * 100) : 0
      monthlyGrossRent = list.reduce((sum: number, p: any) => sum + Number(p.monthlyGrossRent ?? 0), 0)
    }
  } catch (err) {
    console.warn('[dashboard/stats] Failed to fetch property stats from backend:', err)
  }

  try {
    const agingRes = await fetch(`${backendUrl}/api/v1/billing/ar/aging?businessId=${businessUnitId}`)
    if (agingRes.ok) {
      const aging = await agingRes.json()
      totalArOutstanding = Number(aging.buckets?.totalOutstanding || 0)
      delinquentAccountsCount = Array.isArray(aging.items) ? aging.items.filter((i: any) => i.balance > 0).length : 0
    }
  } catch (err) {
    // AR aging fallback
  }

  return {
    totalProperties,
    totalUnits,
    occupiedUnits,
    occupancyRate,
    totalArOutstanding,
    delinquentAccountsCount,
    monthlyGrossRent,
    recentTransactions: [],
  }
})
