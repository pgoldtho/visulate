import { defineEventHandler, getQuery, getRouterParam } from 'h3'
import { useRuntimeConfig } from '#imports'

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig()
  const backendUrl = config.apiBackendUrl || 'http://localhost:4004'
  const tabName = getRouterParam(event, 'tabName')
  const menuName = getRouterParam(event, 'menuName')
  const pageName = getRouterParam(event, 'pageName')
  const query = getQuery(event)
  const subPage = query.subPage ? String(query.subPage) : '1'

  if (!tabName || !menuName || !pageName) {
    return null
  }

  try {
    const url = `${backendUrl}/api/v1/navigation/pages/${encodeURIComponent(tabName)}/${encodeURIComponent(menuName)}/${encodeURIComponent(pageName)}?subPage=${encodeURIComponent(subPage)}`
    const response = await fetch(url)
    if (!response.ok) {
      return null
    }
    return await response.json()
  } catch (err: any) {
    console.error(`[api/navigation/pages/${tabName}/${menuName}/${pageName}] Error fetching page content:`, err?.message)
    return null
  }
})
