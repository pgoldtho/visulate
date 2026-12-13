import { defineEventHandler } from 'h3'
import { useRuntimeConfig } from '#imports'

export interface BusinessUnitDto {
  id: number
  name: string
  code: string
  parentBusinessId?: number | null
  propertyCount: number
  city?: string
  state?: string
}

export default defineEventHandler(async () => {
  const config = useRuntimeConfig()
  const backendUrl = config.apiBackendUrl || 'http://localhost:4004'

  try {
    const response = await fetch(`${backendUrl}/api/v1/contacts/business-units`)
    if (!response.ok) {
      throw new Error(`Backend API returned HTTP ${response.status}`)
    }
    const data = await response.json()
    if (!Array.isArray(data)) {
      return []
    }
    return data.map((bu: any): BusinessUnitDto => ({
      id: Number(bu.businessId),
      name: bu.businessName,
      code: (bu.businessName || 'BU').split(/\s+/).map((w: string) => w[0]).join('').slice(0, 4).toUpperCase(),
      parentBusinessId: bu.parentBusinessId != null ? Number(bu.parentBusinessId) : null,
      propertyCount: Number(bu.propertyCount || 0),
      city: bu.city || undefined,
      state: bu.state || undefined,
    }))
  } catch (err: any) {
    console.error('[api/business-units] Error fetching business units from backend:', err?.message)
    return []
  }
})
