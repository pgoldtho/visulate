import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useNavigationStore } from '@/stores/navigation'

describe('stores/navigation.ts', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.restoreAllMocks()
    ;(globalThis as any).$fetch = vi.fn().mockResolvedValue([])
  })

  it('initializes with default role and empty tabs', () => {
    const store = useNavigationStore()
    expect(store.activeRole).toBe('MANAGER')
    expect(store.tabs.length).toBe(0)
    expect(store.rootTabs.length).toBe(0)
    expect(store.activeSubtabs.length).toBe(0)
    expect(store.contextualMenus.length).toBe(0)
  })

  it('filters rootTabs and activeSubtabs correctly from nested tabs', () => {
    const store = useNavigationStore()
    store.tabs = [
      {
        tabName: 'property',
        tabTitle: 'Property',
        parentTab: null,
        displaySeq: 10,
        tabHref: '/properties',
        subtabs: [
          { tabName: 'property_details', tabTitle: 'Properties', parentTab: 'property', displaySeq: 10, tabHref: '/properties' },
          { tabName: 'property_units', tabTitle: 'Units', parentTab: 'property', displaySeq: 20, tabHref: '/properties' },
        ],
      },
      {
        tabName: 'financials',
        tabTitle: 'Financials',
        parentTab: null,
        displaySeq: 20,
        tabHref: '/billing',
        subtabs: [
          { tabName: 'fin_billing', tabTitle: 'Billing & AR', parentTab: 'financials', displaySeq: 10, tabHref: '/billing' },
        ],
      },
    ]

    expect(store.rootTabs.length).toBe(2)
    expect(store.rootTabs.map(t => t.tabName)).toEqual(['property', 'financials'])

    // When activeL1TabName is 'property'
    store.activeL1TabName = 'property'
    expect(store.activeSubtabs.length).toBe(2)
    expect(store.activeSubtabs[0].tabName).toBe('property_details')

    // Switch activeL1TabName to 'financials'
    store.setActiveL1Tab('financials')
    expect(store.activeL1TabName).toBe('financials')
    expect(store.activeL2TabName).toBe('fin_billing')
    expect(store.activeSubtabs.length).toBe(1)
  })

  it('filters rootTabs and activeSubtabs correctly from flat tabs', () => {
    const store = useNavigationStore()
    store.tabs = [
      { tabName: 'property', tabTitle: 'Property', parentTab: null, displaySeq: 10, tabHref: '/properties' },
      { tabName: 'financials', tabTitle: 'Financials', parentTab: null, displaySeq: 20, tabHref: '/billing' },
      { tabName: 'property_details', tabTitle: 'Properties', parentTab: 'property', displaySeq: 10, tabHref: '/properties' },
      { tabName: 'property_units', tabTitle: 'Units', parentTab: 'property', displaySeq: 20, tabHref: '/properties' },
    ]

    expect(store.rootTabs.length).toBe(2)
    store.activeL1TabName = 'property'
    expect(store.activeSubtabs.length).toBe(2)
    expect(store.activeSubtabs.map(s => s.tabName)).toEqual(['property_details', 'property_units'])
  })

  it('updates role and calls fetchNavigationForActiveRole', async () => {
    const store = useNavigationStore()
    ;(globalThis as any).$fetch = vi.fn().mockResolvedValue([
      { tabName: 'admin', tabTitle: 'Admin', parentTab: null, displaySeq: 1, tabHref: '/admin' },
    ])

    await store.setRole('admin')
    expect(store.activeRole).toBe('ADMIN')
    expect(store.tabs.length).toBe(1)
    expect(store.activeL1TabName).toBe('admin')
  })

  it('fetches roles with fallback on network failure', async () => {
    const store = useNavigationStore()
    ;(globalThis as any).$fetch = vi.fn().mockRejectedValue(new Error('Network error'))

    await store.fetchRoles()
    expect(store.availableRoles.length).toBeGreaterThanOrEqual(7)
    expect(store.availableRoles.some(r => r.roleName === 'MANAGER')).toBe(true)
    expect(store.currentRoleDescription).toBe('Property Manager')
  })

  it('handles contextual menus fetch and reset', async () => {
    const store = useNavigationStore()
    ;(globalThis as any).$fetch = vi.fn().mockResolvedValue([
      {
        tabName: 'property_details',
        menuName: 'overview',
        parentTab: null,
        menuTitle: 'Overview',
        displaySeq: 10,
        pages: [{ tabName: 'property_details', menuName: 'overview', pageName: 'view', subPage: 'main', pageTitle: 'Property Details', displaySeq: 10 }],
        links: [{ linkTitle: 'County Tax Portal', linkUrl: 'https://brevardtax.com', displaySeq: 10 }],
      },
    ])

    await store.fetchContextualMenus('property_details')
    expect(store.contextualMenus.length).toBe(1)
    expect(store.contextualMenus[0].menuTitle).toBe('Overview')
    expect(store.contextualMenus[0].pages[0].pageTitle).toBe('Property Details')
    expect(store.contextualMenus[0].links[0].linkTitle).toBe('County Tax Portal')

    await store.fetchContextualMenus('')
    expect(store.contextualMenus.length).toBe(0)
  })

  it('filters out legacy mobile menus and unwraps pc parent container', async () => {
    const store = useNavigationStore()
    ;(globalThis as any).$fetch = vi.fn().mockResolvedValue([
      { tabName: 'pc', tabTitle: 'PC Container', parentTab: null, displaySeq: 1, tabHref: null },
      { tabName: 'mobi', tabTitle: 'Mobile Container', parentTab: null, displaySeq: 2, tabHref: null },
      { tabName: 'mobi_home', tabTitle: 'Mobile Home', parentTab: 'mobi', displaySeq: 1, tabHref: '/mobi' },
      { tabName: 'home', tabTitle: 'Business', parentTab: 'pc', displaySeq: 10, tabHref: 'property_home_summary.php' },
      { tabName: 'property', tabTitle: 'Property', parentTab: 'pc', displaySeq: 20, tabHref: 'property_details.php' },
      { tabName: 'property_details', tabTitle: 'Properties', parentTab: 'property', displaySeq: 10, tabHref: 'property_details.php' },
    ])

    await store.fetchNavigationForActiveRole()

    // Mobile and PC container tabs must be filtered out
    expect(store.tabs.some(t => t.tabName === 'mobi')).toBe(false)
    expect(store.tabs.some(t => t.tabName === 'pc')).toBe(false)
    expect(store.tabs.some(t => t.tabName === 'mobi_home')).toBe(false)

    // Root tabs should now be 'home' and 'property' with parentTab unwrapped to null
    const rootNames = store.rootTabs.map(t => t.tabName)
    expect(rootNames).toContain('home')
    expect(rootNames).toContain('property')
    expect(rootNames).not.toContain('pc')
    expect(rootNames).not.toContain('mobi')

    // Legacy .php paths must be translated to modern Nuxt routes
    const homeTab = store.tabs.find(t => t.tabName === 'home')
    expect(homeTab?.tabHref).toBe('/business/summary')
    const propTab = store.tabs.find(t => t.tabName === 'property')
    expect(propTab?.tabHref).toBe('/properties')
  })

  it('translates legacy .php links in contextual menus', async () => {
    const store = useNavigationStore()
    ;(globalThis as any).$fetch = vi.fn().mockResolvedValue([
      {
        tabName: 'financials',
        menuName: 'operations',
        parentTab: null,
        menuTitle: 'Operations',
        displaySeq: 10,
        pages: [],
        links: [
          { linkTitle: 'Receiveables', linkUrl: 'payment_receiveable.php', displaySeq: 10 },
          { linkTitle: 'Ledger', linkUrl: 'payment_ledger.php', displaySeq: 20 },
        ],
      },
    ])

    await store.fetchContextualMenus('financials')
    expect(store.contextualMenus[0].links[0].linkUrl).toBe('/billing')
    expect(store.contextualMenus[0].links[1].linkUrl).toBe('/accounting/trial-balance')
  })

  it('passes parentTab query param when fetching L2 contextual menus and fetches L1 menus when L1 has no subtabs', async () => {
    const store = useNavigationStore()
    const fetchMock = vi.fn().mockResolvedValue([])
    ;(globalThis as any).$fetch = fetchMock

    store.tabs = [
      {
        tabName: 'visulate_search',
        tabTitle: 'Florida',
        parentTab: null,
        displaySeq: 1,
        tabHref: '/search',
        subtabs: [],
      },
      {
        tabName: 'property',
        tabTitle: 'Property',
        parentTab: null,
        displaySeq: 20,
        tabHref: '/properties',
        subtabs: [
          { tabName: 'property_details', tabTitle: 'Property', parentTab: 'property', displaySeq: 10, tabHref: '/properties' },
          { tabName: 'property_estimates', tabTitle: 'Estimates', parentTab: 'property', displaySeq: 20, tabHref: '/properties/estimates' },
        ],
      },
    ]

    // Atomic sync to L1='property', L2='property_estimates' fetches ONCE with ?parentTab=property
    await store.syncActiveTabs('property', 'property_estimates')
    expect(store.activeL1TabName).toBe('property')
    expect(store.activeL2TabName).toBe('property_estimates')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/navigation/menus/property_estimates?parentTab=property')

    // L1 tab with no subtabs still fetches contextual menus for itself
    fetchMock.mockClear()
    store.setActiveL1Tab('visulate_search')
    expect(store.activeL1TabName).toBe('visulate_search')
    expect(store.activeL2TabName).toBe('')
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/navigation/menus/visulate_search')
  })

  it('ignores stale out-of-order fetchContextualMenus responses', async () => {
    const store = useNavigationStore()
    let resolveFirst!: (val: any) => void
    let resolveSecond!: (val: any) => void

    const firstPromise = new Promise(res => { resolveFirst = res })
    const secondPromise = new Promise(res => { resolveSecond = res })

    ;(globalThis as any).$fetch = vi.fn()
      .mockReturnValueOnce(firstPromise)
      .mockReturnValueOnce(secondPromise)

    const p1 = store.fetchContextualMenus('property_details', 'property')
    const p2 = store.fetchContextualMenus('property_estimates', 'property')

    // Second request finishes first
    resolveSecond([
      { tabName: 'property_estimates', menuName: 'est', parentTab: 'property', menuTitle: 'Estimates Tools', displaySeq: 10, pages: [], links: [] },
    ])
    await p2
    expect(store.contextualMenus[0]?.menuTitle).toBe('Estimates Tools')

    // Stale first request finishes later — must NOT overwrite newer menus
    resolveFirst([
      { tabName: 'property_details', menuName: 'det', parentTab: 'property', menuTitle: 'Stale Details Menu', displaySeq: 10, pages: [], links: [] },
    ])
    await p1
    expect(store.contextualMenus[0]?.menuTitle).toBe('Estimates Tools')
  })
})
