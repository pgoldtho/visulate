import { defineStore } from 'pinia'
import { resolveModernRoute } from '@/utils/route-mapper'

export interface UserRole {
  roleId: number
  roleName: string
  description?: string | null
}

export interface MenuTab {
  tabName: string
  tabTitle: string
  parentTab: string | null
  displaySeq: number
  tabHref: string | null
  roles?: string[]
  subtabs?: MenuTab[]
}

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

export const useNavigationStore = defineStore('navigation', {
  state: () => ({
    activeRole: 'MANAGER' as string,
    availableRoles: [] as UserRole[],
    tabs: [] as MenuTab[],
    activeL1TabName: 'PROPERTY' as string,
    activeL2TabName: 'PROPERTIES' as string,
    contextualMenus: [] as MenuSection[],
    isLoadingRoles: false,
    isLoadingNavigation: false,
    isLoadingMenus: false,
    error: null as string | null,
  }),

  getters: {
    // Level 1: Root tabs where parentTab is null (excluding legacy mobile/pc tabs)
    rootTabs(state): MenuTab[] {
      return state.tabs.filter(t => {
        const name = t.tabName.toLowerCase()
        const parent = (t.parentTab || '').toLowerCase()
        return !t.parentTab && name !== 'mobi' && name !== 'pc' && parent !== 'mobi' && !name.startsWith('mobi_')
      })
    },

    // Level 2: Subtabs belonging to currently selected L1 tab
    activeSubtabs(state): MenuTab[] {
      const isMobileTab = (t: MenuTab) => {
        const name = t.tabName.toLowerCase()
        const parent = (t.parentTab || '').toLowerCase()
        return name === 'mobi' || name === 'pc' || parent === 'mobi' || name.startsWith('mobi_')
      }
      const parent = state.tabs.find(t => t.tabName.toLowerCase() === state.activeL1TabName.toLowerCase())
      if (parent && parent.subtabs && parent.subtabs.length > 0) {
        return parent.subtabs.filter(s => !isMobileTab(s))
      }
      return state.tabs.filter(t => t.parentTab && t.parentTab.toLowerCase() === state.activeL1TabName.toLowerCase() && !isMobileTab(t))
    },

    currentRoleDescription(state): string {
      const found = state.availableRoles.find(r => r.roleName.toUpperCase() === state.activeRole.toUpperCase())
      return found?.description || 'Active user operational persona'
    },
  },

  actions: {
    async setRole(roleName: string) {
      this.activeRole = roleName.toUpperCase()
      await this.fetchNavigationForActiveRole()
    },

    setActiveL1Tab(tabName: string) {
      this.activeL1TabName = tabName
      const subtabs = this.activeSubtabs
      if (subtabs.length > 0) {
        this.setActiveL2Tab(subtabs[0].tabName)
      } else {
        this.activeL2TabName = ''
        this.contextualMenus = []
      }
    },

    async setActiveL2Tab(tabName: string) {
      this.activeL2TabName = tabName
      await this.fetchContextualMenus(tabName)
    },

    async fetchRoles() {
      this.isLoadingRoles = true
      try {
        if (typeof $fetch === 'function') {
          const data = await $fetch<UserRole[]>('/api/v1/navigation/roles')
          this.availableRoles = data || []
        } else {
          throw new Error('fetch client unavailable')
        }
      } catch (err: any) {
        // Fallback standard roles
        this.availableRoles = [
          { roleId: 1, roleName: 'ADMIN', description: 'System Administrator' },
          { roleId: 2, roleName: 'MANAGER', description: 'Property Manager' },
          { roleId: 3, roleName: 'OWNER', description: 'Property Owner' },
          { roleId: 4, roleName: 'MANAGER_OWNER', description: 'Owner Manager' },
          { roleId: 5, roleName: 'BUSINESS_OWNER', description: 'Business Owner' },
          { roleId: 6, roleName: 'BOOKKEEPING', description: 'Bookkeeper' },
          { roleId: 7, roleName: 'BUYER', description: 'Acquisition Specialist' },
        ]
      } finally {
        this.isLoadingRoles = false
      }
    },

    async fetchNavigationForActiveRole() {
      this.isLoadingNavigation = true
      try {
        if (typeof $fetch === 'function') {
          const data = await $fetch<MenuTab[]>(`/api/v1/navigation/tabs?role=${this.activeRole}`)
          const raw = data || []
          // Clean legacy mobile tabs, unwrap 'pc' parent container, and normalize .php paths
          this.tabs = raw
            .filter(t => {
              const name = t.tabName.toLowerCase()
              const parent = (t.parentTab || '').toLowerCase()
              return name !== 'mobi' && name !== 'pc' && parent !== 'mobi' && !name.startsWith('mobi_')
            })
            .map(t => ({
              ...t,
              parentTab: (t.parentTab && t.parentTab.toLowerCase() === 'pc') ? null : (t.parentTab || null),
              tabHref: resolveModernRoute(t.tabHref),
              subtabs: (t.subtabs || [])
                .filter(s => {
                  const sName = s.tabName.toLowerCase()
                  const sParent = (s.parentTab || '').toLowerCase()
                  return sName !== 'mobi' && sName !== 'pc' && sParent !== 'mobi' && !sName.startsWith('mobi_')
                })
                .map(s => ({
                  ...s,
                  parentTab: (s.parentTab && s.parentTab.toLowerCase() === 'pc') ? null : (s.parentTab || null),
                  tabHref: resolveModernRoute(s.tabHref),
                })),
            }))
        }
        if (this.rootTabs.length > 0 && !this.rootTabs.some(t => t.tabName.toLowerCase() === this.activeL1TabName.toLowerCase())) {
          this.setActiveL1Tab(this.rootTabs[0].tabName)
        } else if (this.activeL1TabName) {
          const subtabs = this.activeSubtabs
          if (subtabs.length > 0 && !subtabs.some(s => s.tabName.toLowerCase() === this.activeL2TabName.toLowerCase())) {
            this.setActiveL2Tab(subtabs[0].tabName)
          } else if (this.activeL2TabName) {
            await this.fetchContextualMenus(this.activeL2TabName)
          }
        }
      } catch (err: any) {
        console.error('[stores/navigation] Failed to fetch navigation for role:', err?.message || err)
      } finally {
        this.isLoadingNavigation = false
      }
    },

    async fetchContextualMenus(tabName: string) {
      if (!tabName) {
        this.contextualMenus = []
        return
      }
      this.isLoadingMenus = true
      try {
        if (typeof $fetch === 'function') {
          const data = await $fetch<MenuSection[]>(`/api/v1/navigation/menus/${encodeURIComponent(tabName)}`)
          this.contextualMenus = (data || []).map(m => ({
            ...m,
            links: (m.links || []).map(l => ({
              ...l,
              linkUrl: resolveModernRoute(l.linkUrl),
            })),
          }))
        } else {
          this.contextualMenus = []
        }
      } catch (err: any) {
        console.error('[stores/navigation] Failed to fetch contextual menus:', err?.message || err)
        this.contextualMenus = []
      } finally {
        this.isLoadingMenus = false
      }
    },
  },
})
