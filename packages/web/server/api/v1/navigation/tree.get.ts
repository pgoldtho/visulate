import { defineEventHandler, getQuery } from 'h3'
import { useRuntimeConfig } from '#imports'

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig()
  const backendUrl = config.apiBackendUrl || 'http://localhost:4004'
  const query = getQuery(event)

  try {
    const roleParam = query.role ? `?role=${encodeURIComponent(String(query.role))}` : ''
    const response = await fetch(`${backendUrl}/api/v1/navigation/tree${roleParam}`)
    if (!response.ok) {
      throw new Error(`Backend API returned HTTP ${response.status}`)
    }
    return await response.json()
  } catch (err: any) {
    console.error('[api/navigation/tree] Error fetching navigation tree from backend:', err?.message)
    return null
  }
})
