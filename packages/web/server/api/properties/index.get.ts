import { createError, defineEventHandler, getQuery } from 'h3'
import { useRuntimeConfig } from '#imports'

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig()
  const backendUrl = config.apiBackendUrl || 'http://localhost:4004'
  const query = getQuery(event)



  try {
    const params = new URLSearchParams()
    if (
      query.businessId !== undefined &&
      query.businessId !== null &&
      String(query.businessId).trim() !== '' &&
      String(query.businessId) !== 'undefined'
    ) {
      params.append('businessId', String(query.businessId))
    }
    if (query.status) params.append('status', String(query.status))
    if (query.limit) params.append('limit', String(query.limit))
    if (query.offset) params.append('offset', String(query.offset))

    const url = `${backendUrl}/api/v1/properties${params.toString() ? `?${params.toString()}` : ''}`
    const response = await fetch(url)

    if (!response.ok) {
      throw new Error(`Backend API returned HTTP ${response.status}`)
    }

    const data = await response.json()
    const list = Array.isArray(data) ? data : (data.properties || [])

    return list.map((p: any) => {
      const coords = p.geom?.coordinates || []
      const unitCount = Number(p.unitCount ?? p.units ?? 0)
      const occupiedUnits = Number(p.occupiedUnits ?? 0)
      const monthlyGrossRent = Number(p.monthlyGrossRent ?? 0)
      const occupancyRate = Number(
        p.occupancyRate ?? (unitCount > 0 ? Math.round((occupiedUnits / unitCount) * 100) : 0)
      )

      return {
        propertyId: Number(p.propertyId),
        propertyName: p.name || p.address1,
        address: p.address2 ? `${p.address1}, ${p.address2}` : p.address1,
        city: p.city || '',
        state: p.state || '',
        zipcode: p.zipcode || '',
        unitCount,
        occupiedUnits,
        monthlyGrossRent,
        occupancyRate,
        latitude: coords[1] !== undefined ? coords[1] : undefined,
        longitude: coords[0] !== undefined ? coords[0] : undefined,
        businessUnitId: Number(p.businessId || 1),
        status: p.status || 'ACTIVE',
      }
    })
  } catch (err: any) {
    console.error('[api/properties] Error fetching real property data from backend:', err?.message)
    return []
  }
})
