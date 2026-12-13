import { describe, it, expect } from 'vitest'
import type { MenuTab } from '@/stores/navigation'
import { resolveTabRoute } from '@/utils/route-mapper'
import {
  matchRouteToTabs,
  buildPropertyContextRoute,
  buildL2NavigationTarget,
  isPropertyScopedContext,
  isBusinessUnitScopedContext,
} from '@/utils/navigation-sync'

// Mirrors real migrated Oracle -> PostgreSQL property_mgmt navigation hierarchy
// where Florida (visulate_search / public) precedes Business, Property, Tenant, Payment
const FULL_MENU_TREE: MenuTab[] = [
  {
    tabName: 'visulate_search',
    tabTitle: 'Florida',
    parentTab: null,
    displaySeq: 1,
    // Even if DB still holds legacy '/properties' on Florida, resolveTabRoute & matchRouteToTabs must not hijack Property
    tabHref: '/properties',
    subtabs: [],
  },
  {
    tabName: 'public',
    tabTitle: 'Florida Info',
    parentTab: null,
    displaySeq: 2,
    tabHref: '/business/summary',
    subtabs: [
      { tabName: 'fl_cities', tabTitle: 'Florida Cities', parentTab: 'public', displaySeq: 10, tabHref: '/business/summary' },
      { tabName: 'fl_counties', tabTitle: 'Counties', parentTab: 'public', displaySeq: 20, tabHref: '/business/summary' },
    ],
  },
  {
    tabName: 'home',
    tabTitle: 'Business',
    parentTab: null,
    displaySeq: 10,
    tabHref: '/business/summary',
    subtabs: [
      { tabName: 'property_home_summary', tabTitle: 'Snapshot', parentTab: 'home', displaySeq: 10, tabHref: '/business/summary' },
      { tabName: 'property_business_units', tabTitle: 'Business units', parentTab: 'home', displaySeq: 20, tabHref: '/business/units' },
      { tabName: 'property_partners', tabTitle: 'Partners', parentTab: 'home', displaySeq: 30, tabHref: '/business/partners' },
    ],
  },
  {
    tabName: 'property',
    tabTitle: 'Property',
    parentTab: null,
    displaySeq: 20,
    tabHref: '/properties',
    subtabs: [
      { tabName: 'property_details', tabTitle: 'Property', parentTab: 'property', displaySeq: 20, tabHref: '/properties' },
      { tabName: 'property_estimates', tabTitle: 'Estimates', parentTab: 'property', displaySeq: 30, tabHref: '/properties/estimates' },
      { tabName: 'property_finance', tabTitle: 'Finance', parentTab: 'property', displaySeq: 40, tabHref: '/properties/finance' },
      { tabName: 'property_expence', tabTitle: 'Expense', parentTab: 'property', displaySeq: 50, tabHref: '/properties/expenses' },
      { tabName: 'property_summary', tabTitle: 'Summary', parentTab: 'property', displaySeq: 60, tabHref: '/properties/summary' },
    ],
  },
  {
    tabName: 'tenant',
    tabTitle: 'Tenant',
    parentTab: null,
    displaySeq: 30,
    tabHref: '/tenants',
    subtabs: [
      { tabName: 'tenant_peoples', tabTitle: 'People', parentTab: 'tenant', displaySeq: 10, tabHref: '/tenants/people' },
      { tabName: 'tenant_agreements', tabTitle: 'Agreements', parentTab: 'tenant', displaySeq: 20, tabHref: '/tenants/agreements' },
      { tabName: 'tenant_tenants', tabTitle: 'Tenants', parentTab: 'tenant', displaySeq: 30, tabHref: '/tenants' },
      { tabName: 'tenant_actions', tabTitle: 'Actions', parentTab: 'tenant', displaySeq: 40, tabHref: '/tenants/actions' },
    ],
  },
  {
    tabName: 'payment',
    tabTitle: 'Payment',
    parentTab: null,
    displaySeq: 40,
    tabHref: '/financials',
    subtabs: [
      { tabName: 'payment_receiveable', tabTitle: 'Receiveable', parentTab: 'payment', displaySeq: 30, tabHref: '/billing' },
      { tabName: 'payment_ledger', tabTitle: 'Ledger', parentTab: 'payment', displaySeq: 60, tabHref: '/accounting/trial-balance' },
    ],
  },
]

describe('utils/navigation-sync.ts', () => {
  describe('resolveTabRoute disambiguation', () => {
    it('disambiguates visulate_search and public tabs away from /properties and /business/summary', () => {
      expect(resolveTabRoute('visulate_search', '/properties', null)).toBe('/search')
      expect(resolveTabRoute('visulate_search', 'visulate_search.php', null)).toBe('/search')
      expect(resolveTabRoute('public', '/business/summary', null)).toBe('/content')
      expect(resolveTabRoute('fl_cities', '/business/summary', 'public')).toBe('/content/fl_cities')
      expect(resolveTabRoute('property_details', '/properties', 'property')).toBe('/properties')
      expect(resolveTabRoute('property_home_summary', '/business/summary', 'home')).toBe('/business/summary')
    })
  })

  describe('matchRouteToTabs (L1/L2 synchronization)', () => {
    it('keeps Property L1 active when clicking a property (/properties/42) instead of resetting to Florida', () => {
      const match = matchRouteToTabs('/properties/42', {}, FULL_MENU_TREE, 'property', 'property_details')
      expect(match).toEqual({ l1TabName: 'property', l2TabName: 'property_details' })
    })

    it('keeps Property L1 active and selects the exact L2 subtab for Estimates, Finance, Expense, and Summary', () => {
      expect(matchRouteToTabs('/properties/estimates', { propId: '42' }, FULL_MENU_TREE, 'property', 'property_details')).toEqual({
        l1TabName: 'property',
        l2TabName: 'property_estimates',
      })
      expect(matchRouteToTabs('/properties/finance', { propId: '42' }, FULL_MENU_TREE, 'property', 'property_estimates')).toEqual({
        l1TabName: 'property',
        l2TabName: 'property_finance',
      })
      expect(matchRouteToTabs('/properties/expenses', { propId: '42' }, FULL_MENU_TREE, 'property', 'property_finance')).toEqual({
        l1TabName: 'property',
        l2TabName: 'property_expence',
      })
      expect(matchRouteToTabs('/properties/summary', { propId: '42' }, FULL_MENU_TREE, 'property', 'property_expence')).toEqual({
        l1TabName: 'property',
        l2TabName: 'property_summary',
      })
    })

    it('matches nested L2 subtabs under Business, Tenant, and Payment without jumping to Florida', () => {
      expect(matchRouteToTabs('/business/summary', {}, FULL_MENU_TREE, 'home', 'property_home_summary')).toEqual({
        l1TabName: 'home',
        l2TabName: 'property_home_summary',
      })
      expect(matchRouteToTabs('/tenants/agreements', { propId: '101' }, FULL_MENU_TREE, 'tenant', 'tenant_tenants')).toEqual({
        l1TabName: 'tenant',
        l2TabName: 'tenant_agreements',
      })
      expect(matchRouteToTabs('/accounting/trial-balance', {}, FULL_MENU_TREE, 'payment', 'payment_receiveable')).toEqual({
        l1TabName: 'payment',
        l2TabName: 'payment_ledger',
      })
    })

    it('matches CMS contextual menu routes (/content/<tab>/<menu>/<page>) to their owning L1 & L2 tabs', () => {
      expect(matchRouteToTabs('/content/fl_cities/counties/brevard', { subPage: '1' }, FULL_MENU_TREE, 'public', 'fl_cities')).toEqual({
        l1TabName: 'public',
        l2TabName: 'fl_cities',
      })
    })

    it('resolves explicit ?m2= query parameter to matching L1 and L2 tabs', () => {
      expect(matchRouteToTabs('/properties', { m2: 'property_finance', propId: '42' }, FULL_MENU_TREE, 'visulate_search', '')).toEqual({
        l1TabName: 'property',
        l2TabName: 'property_finance',
      })
    })
  })

  describe('Bidirectional Context Sidebar <-> Level 2 Sub-Page URL builders', () => {
    const propertySubtabs = FULL_MENU_TREE.find(t => t.tabName === 'property')!.subtabs!
    const tenantSubtabs = FULL_MENU_TREE.find(t => t.tabName === 'tenant')!.subtabs!

    it('clicking a property in the side context menu preserves active L2 sub-page (Estimates/Finance/Expense/Summary)', () => {
      const estimatesTab = propertySubtabs.find(s => s.tabName === 'property_estimates')
      const financeTab = propertySubtabs.find(s => s.tabName === 'property_finance')
      const expenseTab = propertySubtabs.find(s => s.tabName === 'property_expence')
      const summaryTab = propertySubtabs.find(s => s.tabName === 'property_summary')
      const detailsTab = propertySubtabs.find(s => s.tabName === 'property_details')

      expect(buildPropertyContextRoute('property', estimatesTab, 42, '/properties/estimates')).toBe('/properties/estimates?propId=42')
      expect(buildPropertyContextRoute('property', financeTab, 99, '/properties/finance?propId=42')).toBe('/properties/finance?propId=99')
      expect(buildPropertyContextRoute('property', expenseTab, 42, '/properties/expenses')).toBe('/properties/expenses?propId=42')
      expect(buildPropertyContextRoute('property', summaryTab, 42, '/properties/summary')).toBe('/properties/summary?propId=42')
      expect(buildPropertyContextRoute('property', detailsTab, 42, '/properties')).toBe('/properties/42')
    })

    it('clicking a different L2 subtab preserves selectedPropertyId across Property and Tenant sub-pages', () => {
      const detailsTab = propertySubtabs.find(s => s.tabName === 'property_details')!
      const estimatesTab = propertySubtabs.find(s => s.tabName === 'property_estimates')!
      const financeTab = propertySubtabs.find(s => s.tabName === 'property_finance')!
      const agreementsTab = tenantSubtabs.find(s => s.tabName === 'tenant_agreements')!

      expect(buildL2NavigationTarget('property', estimatesTab, 42)).toBe('/properties/estimates?propId=42')
      expect(buildL2NavigationTarget('property', financeTab, 42)).toBe('/properties/finance?propId=42')
      expect(buildL2NavigationTarget('property', detailsTab, 42)).toBe('/properties/42')
      expect(buildL2NavigationTarget('property', estimatesTab, null)).toBe('/properties/estimates')
      expect(buildL2NavigationTarget('tenant', agreementsTab, 42)).toBe('/tenants/agreements?propId=42')
    })

    it('identifies property-scoped and business-unit-scoped sidebar contexts accurately', () => {
      expect(isPropertyScopedContext('property', '/properties/estimates')).toBe(true)
      expect(isPropertyScopedContext('tenant', '/tenants/agreements')).toBe(true)
      expect(isPropertyScopedContext('home', '/business/summary')).toBe(false)

      expect(isBusinessUnitScopedContext('home', '/business/summary')).toBe(true)
      expect(isBusinessUnitScopedContext('payment', '/billing')).toBe(true)
      expect(isBusinessUnitScopedContext('property', '/properties')).toBe(false)
    })
  })
})
