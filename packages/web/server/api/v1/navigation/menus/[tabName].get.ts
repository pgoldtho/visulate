import { defineEventHandler, getRouterParam } from 'h3'
import { useRuntimeConfig } from '#imports'

export interface MenuPageSummary {
  tabName: string
  menuName: string
  pageName: string
  subPage: string
  pageTitle: string
  displaySeq: number
}

export interface MenuSection {
  tabName: string
  menuName: string
  parentTab: string | null
  menuTitle: string
  displaySeq: number
  pages: MenuPageSummary[]
  links: { linkTitle: string; linkUrl: string; displaySeq: number }[]
}

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig()
  const backendUrl = config.apiBackendUrl || 'http://localhost:4004'
  const tabName = getRouterParam(event, 'tabName')

  if (!tabName) {
    return []
  }

  try {
    const response = await fetch(`${backendUrl}/api/v1/navigation/menus/${encodeURIComponent(tabName)}`)
    if (!response.ok) {
      throw new Error(`Backend API returned HTTP ${response.status}`)
    }
    return await response.json()
  } catch (err: any) {
    console.error(`[api/navigation/menus/${tabName}] Error fetching contextual menus from backend:`, err?.message)
    // Return standard fallback contextual menu for resilient UX
    return [
      {
        tabName,
        menuName: 'operations',
        parentTab: null,
        menuTitle: 'Operations',
        displaySeq: 10,
        pages: [
          {
            tabName,
            menuName: 'operations',
            pageName: 'overview',
            subPage: 'main',
            pageTitle: 'Overview & Details',
            displaySeq: 10,
          },
        ],
        links: [
          {
            linkTitle: 'Quick Documentation',
            linkUrl: '#',
            displaySeq: 10,
          },
        ],
      },
    ]
  }
})
