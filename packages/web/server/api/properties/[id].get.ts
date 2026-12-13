import { defineEventHandler, getRouterParam, createError } from 'h3'
import { useRuntimeConfig } from '#imports'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  if (!id) {
    throw createError({ statusCode: 400, statusMessage: 'Property ID is required' })
  }

  const config = useRuntimeConfig()
  const backendUrl = config.apiBackendUrl || 'http://localhost:4004'

  try {
    const propRes = await fetch(`${backendUrl}/api/v1/properties/${id}`)
    if (!propRes.ok) {
      if (propRes.status === 404) {
        throw createError({ statusCode: 404, statusMessage: `Property #${id} not found` })
      }
      throw createError({ statusCode: propRes.status, statusMessage: `Backend returned HTTP ${propRes.status}` })
    }

    const prop = await propRes.json()

    let units: any[] = []
    try {
      const unitsRes = await fetch(`${backendUrl}/api/v1/properties/${id}/units`)
      if (unitsRes.ok) {
        const unitsData = await unitsRes.json()
        units = Array.isArray(unitsData) ? unitsData : []
      }
    } catch {
      // Units fallback to empty
    }

    const coords = prop.geom?.coordinates || []
    const mappedUnits = units.map((u: any) => ({
      unitId: Number(u.unitId),
      unitNumber: u.unitName || String(u.unitId),
      bedrooms: u.beds !== undefined && u.beds !== null ? Number(u.beds) : 0,
      bathrooms: u.baths !== undefined && u.baths !== null ? Number(u.baths) : 0,
      sqft: u.sqFt !== undefined && u.sqFt !== null ? Number(u.sqFt) : 0,
      targetRent: u.targetRent !== undefined && u.targetRent !== null ? Number(u.targetRent) : 0,
      status: u.status || 'VACANT',
      tenantName: undefined,
      leaseEnd: undefined,
    }))

    const occupiedUnits = mappedUnits.filter((u) => u.status === 'OCCUPIED').length
    const unitCount = mappedUnits.length > 0 ? mappedUnits.length : Number(prop.unitCount ?? prop.units ?? 0)
    const occupancyRate = unitCount > 0 ? Math.round((occupiedUnits / unitCount) * 100) : (Number(prop.occupancyRate) || 0)
    const monthlyGrossRent = mappedUnits.reduce((sum, u) => sum + (u.targetRent || 0), 0) || Number(prop.monthlyGrossRent ?? 0)

    return {
      propertyId: Number(prop.propertyId),
      businessUnitId: Number(prop.businessId || 0),
      propertyName: prop.name || prop.address1,
      address: prop.address2 ? `${prop.address1}, ${prop.address2}` : prop.address1,
      city: prop.city || '',
      state: prop.state || '',
      zipcode: prop.zipcode || '',
      unitCount,
      occupiedUnits,
      occupancyRate,
      monthlyGrossRent,
      latitude: coords[1] ?? 0,
      longitude: coords[0] ?? 0,
      units: mappedUnits,
      actions: [],
    }
  } catch (err: any) {
    if (err.statusCode) throw err
    console.error(`[api/properties/${id}] Error fetching real property detail:`, err?.message)
    throw createError({
      statusCode: 500,
      statusMessage: `Failed to fetch property #${id}: ${err?.message || 'Server error'}`,
    })
  }
})
