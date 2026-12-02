import { defineEventHandler } from 'h3'
import { useRuntimeConfig } from '#imports'

export default defineEventHandler(async () => {
  const config = useRuntimeConfig()
  const backendUrl = config.apiBackendUrl || 'http://localhost:4004'

  try {
    const response = await fetch(`${backendUrl}/api/v1/navigation/roles`)
    if (!response.ok) {
      throw new Error(`Backend API returned HTTP ${response.status}`)
    }
    return await response.json()
  } catch (err: any) {
    console.error('[api/navigation/roles] Error fetching roles from backend:', err?.message)
    return []
  }
})
