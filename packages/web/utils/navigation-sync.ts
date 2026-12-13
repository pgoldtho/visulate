import type { MenuTab } from '@/stores/navigation'
import { resolveTabRoute } from '@/utils/route-mapper'

export interface TabMatchResult {
  l1TabName: string
  l2TabName: string
}

const CATCHALL_ROOT_NAMES = new Set(['public', 'visulate_search', 'florida'])

function normalizePath(p: string | null | undefined): string {
  if (!p) return ''
  const withoutQuery = p.split('?')[0].trim()
  if (!withoutQuery || withoutQuery === '#') return '#'
  const withSlash = withoutQuery.startsWith('/') ? withoutQuery : `/${withoutQuery}`
  return withSlash.length > 1 ? withSlash.replace(/\/+$/, '') : withSlash
}

/**
 * Checks if `path` matches `href` exactly or on a clean path segment boundary.
 * E.g. `/properties/estimates` matches `/properties`, but `/properties-archive` does NOT.
 */
export function isSegmentPrefixMatch(path: string, href: string): boolean {
  const normPath = normalizePath(path).toLowerCase()
  const normHref = normalizePath(href).toLowerCase()
  if (!normHref || normHref === '#') return false
  if (normPath === normHref) return true
  if (normHref === '/') return false
  return normPath.startsWith(`${normHref}/`)
}

/**
 * Extracts Level 1 root tabs from either nested or flat tab structures.
 */
export function getRootTabs(tabs: MenuTab[]): MenuTab[] {
  return tabs.filter(t => {
    const name = t.tabName.toLowerCase()
    const parent = (t.parentTab || '').toLowerCase()
    return !t.parentTab && name !== 'mobi' && name !== 'pc' && parent !== 'mobi' && !name.startsWith('mobi_')
  })
}

/**
 * Returns all (L1, L2) pairs across both nested `rootTab.subtabs` and flat `tabs` entries.
 */
export function getAllSubtabPairs(tabs: MenuTab[]): Array<{ l1: MenuTab; l2: MenuTab }> {
  const roots = getRootTabs(tabs)
  const rootByLower = new Map<string, MenuTab>()
  for (const r of roots) {
    rootByLower.set(r.tabName.toLowerCase(), r)
  }

  const pairs: Array<{ l1: MenuTab; l2: MenuTab }> = []
  const seen = new Set<string>()

  // 1. Nested subtabs under root tabs (standard backend API shape)
  for (const root of roots) {
    for (const sub of root.subtabs || []) {
      const key = `${root.tabName.toLowerCase()}:${sub.tabName.toLowerCase()}`
      if (!seen.has(key)) {
        seen.add(key)
        pairs.push({ l1: root, l2: sub })
      }
    }
  }

  // 2. Flat subtabs referencing parentTab (fallback / test fixture shape)
  for (const tab of tabs) {
    if (!tab.parentTab) continue
    const parent = rootByLower.get(tab.parentTab.toLowerCase())
    if (!parent) continue
    const key = `${parent.tabName.toLowerCase()}:${tab.tabName.toLowerCase()}`
    if (!seen.has(key)) {
      seen.add(key)
      pairs.push({ l1: parent, l2: tab })
    }
  }

  return pairs
}

function getSubtabsForRoot(tabs: MenuTab[], root: MenuTab): MenuTab[] {
  if (root.subtabs && root.subtabs.length > 0) {
    return root.subtabs
  }
  const rootLower = root.tabName.toLowerCase()
  return tabs.filter(t => t.parentTab && t.parentTab.toLowerCase() === rootLower)
}

function getPreferredL2ForRoot(tabs: MenuTab[], root: MenuTab, currentL1: string, currentL2: string): string {
  const subtabs = getSubtabsForRoot(tabs, root)
  if (subtabs.length === 0) return ''
  if (
    currentL1.toLowerCase() === root.tabName.toLowerCase() &&
    currentL2 &&
    subtabs.some(s => s.tabName.toLowerCase() === currentL2.toLowerCase())
  ) {
    return currentL2
  }
  return subtabs[0].tabName
}

/**
 * Resolves the active (L1, L2) tabs for a given route path and query parameters.
 *
 * Key invariants:
 *  - Evaluates Level 2 subtabs (both nested and flat) BEFORE Level 1 root tabs.
 *  - Prefers exact path match and longest segment-boundary prefix match over shorter prefixes.
 *  - On route collisions, preserves the currently active L1/L2 tab and prefers specific domain tabs
 *    over catch-all/public tabs (e.g., Florida / visulate_search) so navigating to /properties/:id
 *    or /properties/estimates NEVER snaps L1 back to Florida.
 */
export function matchRouteToTabs(
  path: string,
  query: Record<string, any> | undefined,
  tabs: MenuTab[],
  currentL1TabName: string,
  currentL2TabName: string
): TabMatchResult | null {
  if (!tabs || tabs.length === 0) return null

  const normPath = normalizePath(path)
  const normPathLower = normPath.toLowerCase()
  const roots = getRootTabs(tabs)
  const subtabPairs = getAllSubtabPairs(tabs)
  const curL1Lower = (currentL1TabName || '').toLowerCase()
  const curL2Lower = (currentL2TabName || '').toLowerCase()

  // Priority 0a: Explicit ?m2=<tabName> query parameter (legacy PHP parity)
  const m2Param = query?.m2 ? String(query.m2).trim().toLowerCase() : ''
  if (m2Param) {
    const pair = subtabPairs.find(p => p.l2.tabName.toLowerCase() === m2Param)
    if (pair) {
      return { l1TabName: pair.l1.tabName, l2TabName: pair.l2.tabName }
    }
  }

  // Priority 0b: CMS / contextual menu page routes: /content/<tabName>[/<menu>/<page>]
  if (normPathLower.startsWith('/content/')) {
    const segments = normPath.split('/').filter(Boolean)
    const tabSegment = segments[1] ? decodeURIComponent(segments[1]).toLowerCase() : ''
    if (tabSegment) {
      const subPair = subtabPairs.find(p => p.l2.tabName.toLowerCase() === tabSegment)
      if (subPair) {
        return { l1TabName: subPair.l1.tabName, l2TabName: subPair.l2.tabName }
      }
      const rootMatch = roots.find(r => r.tabName.toLowerCase() === tabSegment)
      if (rootMatch) {
        return {
          l1TabName: rootMatch.tabName,
          l2TabName: getPreferredL2ForRoot(tabs, rootMatch, currentL1TabName, currentL2TabName),
        }
      }
    }
  }

  // Priority 0c: Numeric property detail route (/properties/42) always belongs to Property -> property_details
  if (/^\/properties\/\d+$/.test(normPathLower)) {
    const propRoot = roots.find(r => {
      const n = r.tabName.toLowerCase()
      return n === 'property' || n === 'properties'
    })
    if (propRoot) {
      const subs = getSubtabsForRoot(tabs, propRoot)
      const detailsSub =
        subs.find(s => s.tabName.toLowerCase() === 'property_details') ||
        subs.find(s => normalizePath(resolveTabRoute(s.tabName, s.tabHref, propRoot.tabName)).toLowerCase() === '/properties') ||
        subs[0]
      return {
        l1TabName: propRoot.tabName,
        l2TabName: detailsSub ? detailsSub.tabName : '',
      }
    }
  }

  // Priority 1: Score all Level 2 subtabs (exact > longest prefix > active L1/L2 > non-catchall)
  let bestL2: { pair: { l1: MenuTab; l2: MenuTab }; score: number } | null = null
  for (const pair of subtabPairs) {
    const resolved = normalizePath(resolveTabRoute(pair.l2.tabName, pair.l2.tabHref, pair.l1.tabName))
    if (!isSegmentPrefixMatch(normPath, resolved)) continue

    let score = resolved.length * 10
    if (normPathLower === resolved.toLowerCase()) score += 1000
    if (pair.l1.tabName.toLowerCase() === curL1Lower) score += 50
    if (pair.l2.tabName.toLowerCase() === curL2Lower) score += 25
    if (!CATCHALL_ROOT_NAMES.has(pair.l1.tabName.toLowerCase())) score += 5

    if (!bestL2 || score > bestL2.score) {
      bestL2 = { pair, score }
    }
  }
  if (bestL2) {
    return {
      l1TabName: bestL2.pair.l1.tabName,
      l2TabName: bestL2.pair.l2.tabName,
    }
  }

  // Priority 2: Score Level 1 root tabs
  let bestL1: { root: MenuTab; score: number } | null = null
  for (const root of roots) {
    const resolved = normalizePath(resolveTabRoute(root.tabName, root.tabHref, null))
    if (!isSegmentPrefixMatch(normPath, resolved)) continue

    let score = resolved.length * 10
    if (normPathLower === resolved.toLowerCase()) score += 1000
    if (root.tabName.toLowerCase() === curL1Lower) score += 50
    if (!CATCHALL_ROOT_NAMES.has(root.tabName.toLowerCase())) score += 5

    if (!bestL1 || score > bestL1.score) {
      bestL1 = { root, score }
    }
  }
  if (bestL1) {
    return {
      l1TabName: bestL1.root.tabName,
      l2TabName: getPreferredL2ForRoot(tabs, bestL1.root, currentL1TabName, currentL2TabName),
    }
  }

  // Priority 3: Contextual L3 menu route pattern /<tabName>/<menuName>/<pageName>
  const rawSegments = normPath.split('/').filter(Boolean)
  if (rawSegments.length >= 2) {
    const firstSeg = decodeURIComponent(rawSegments[0]).toLowerCase()
    const subPair = subtabPairs.find(p => p.l2.tabName.toLowerCase() === firstSeg)
    if (subPair) {
      return { l1TabName: subPair.l1.tabName, l2TabName: subPair.l2.tabName }
    }
    const rootMatch = roots.find(r => r.tabName.toLowerCase() === firstSeg)
    if (rootMatch) {
      return {
        l1TabName: rootMatch.tabName,
        l2TabName: getPreferredL2ForRoot(tabs, rootMatch, currentL1TabName, currentL2TabName),
      }
    }
  }

  // Priority 4: Well-known domain prefix fallbacks
  const prefixMatchers: Array<{ test: (p: string) => boolean; names: string[] }> = [
    { test: p => p === '/properties' || p.startsWith('/properties/'), names: ['property', 'properties'] },
    { test: p => p === '/tenants' || p.startsWith('/tenants/'), names: ['tenant'] },
    { test: p => p === '/billing' || p.startsWith('/billing/') || p === '/accounting' || p.startsWith('/accounting/') || p === '/financials' || p.startsWith('/financials/'), names: ['payment', 'financials'] },
    { test: p => p === '/business' || p.startsWith('/business/'), names: ['home'] },
    { test: p => p === '/advertise' || p.startsWith('/advertise/'), names: ['advertise'] },
    { test: p => p === '/admin' || p.startsWith('/admin/'), names: ['admin'] },
    { test: p => p === '/ai-assistant' || p.startsWith('/ai-assistant/'), names: ['ai_copilot'] },
    { test: p => p === '/search' || p.startsWith('/search/'), names: ['visulate_search', 'florida'] },
    { test: p => p === '/content' || p.startsWith('/content/'), names: ['public', 'florida'] },
  ]

  for (const matcher of prefixMatchers) {
    if (!matcher.test(normPathLower)) continue
    const root = roots.find(r => matcher.names.includes(r.tabName.toLowerCase()))
    if (root) {
      return {
        l1TabName: root.tabName,
        l2TabName: getPreferredL2ForRoot(tabs, root, currentL1TabName, currentL2TabName),
      }
    }
  }

  return null
}

/**
 * Returns true if the current navigation context is property-scoped (displays the grouped property sidebar).
 */
export function isPropertyScopedContext(activeL1TabName: string, routePath: string): boolean {
  const l1 = (activeL1TabName || '').toLowerCase()
  const p = (routePath || '').toLowerCase()
  return (
    l1 === 'property' ||
    l1 === 'properties' ||
    l1 === 'tenant' ||
    p === '/properties' ||
    p.startsWith('/properties/') ||
    p === '/tenants' ||
    p.startsWith('/tenants/')
  )
}

/**
 * Returns true if the current navigation context is business-unit scoped (displays the Business Units sidebar,
 * matching legacy PHP header2.tpl for Business and Payment/Financials domains).
 */
export function isBusinessUnitScopedContext(activeL1TabName: string, routePath: string): boolean {
  const l1 = (activeL1TabName || '').toLowerCase()
  const p = (routePath || '').toLowerCase()
  return (
    l1 === 'home' ||
    l1 === 'payment' ||
    l1 === 'financials' ||
    p.startsWith('/business') ||
    p.startsWith('/financials') ||
    p.startsWith('/billing') ||
    p.startsWith('/accounting')
  )
}

/**
 * Builds the target URL when clicking a property in the left context sidebar.
 * Preserves the currently active L1 & L2 sub-page (exact parity with legacy PHP
 * `?m2=<current_level2>&prop_id=<id>`).
 */
export function buildPropertyContextRoute(
  activeL1TabName: string,
  activeL2Tab: MenuTab | undefined,
  propertyId: number,
  currentPath: string
): string {
  const l2Name = (activeL2Tab?.tabName || '').toLowerCase()
  const l2Href = activeL2Tab
    ? normalizePath(resolveTabRoute(activeL2Tab.tabName, activeL2Tab.tabHref, activeL2Tab.parentTab || activeL1TabName))
    : ''

  // Property Details subtab (or direct /properties/:id view) navigates to /properties/:id
  if (
    l2Name === 'property_details' ||
    l2Href === '/properties' ||
    (!activeL2Tab && (/^\/properties(\/\d+)?$/i.test(normalizePath(currentPath))))
  ) {
    return `/properties/${propertyId}`
  }

  // Other property-scoped or tenant-scoped L2 sub-pages stay on the current L2 route with ?propId=<id>
  if (l2Href && l2Href !== '#') {
    return `${l2Href}?propId=${propertyId}`
  }

  return `/properties/${propertyId}`
}

/**
 * Builds the target URL when clicking a Level 2 subtab.
 * Preserves the currently selected property context (`selectedPropertyId`) across property/tenant sub-pages.
 */
export function buildL2NavigationTarget(
  activeL1TabName: string,
  sub: MenuTab,
  selectedPropertyId: number | null
): string {
  const href = normalizePath(resolveTabRoute(sub.tabName, sub.tabHref, sub.parentTab || activeL1TabName))
  if (!href || href === '#') return '#'

  if (selectedPropertyId !== null) {
    const l2Name = sub.tabName.toLowerCase()
    const l1Lower = (sub.parentTab || activeL1TabName || '').toLowerCase()
    const isPropDomain =
      l1Lower === 'property' ||
      l1Lower === 'properties' ||
      l1Lower === 'tenant' ||
      href === '/properties' ||
      href.startsWith('/properties/') ||
      href === '/tenants' ||
      href.startsWith('/tenants/')

    if (isPropDomain) {
      if (l2Name === 'property_details' || href === '/properties') {
        return `/properties/${selectedPropertyId}`
      }
      return `${href}?propId=${selectedPropertyId}`
    }
  }

  return href
}
