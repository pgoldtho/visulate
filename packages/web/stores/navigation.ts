import { defineStore } from 'pinia'
import { resolveModernRoute, resolveTabRoute } from '@/utils/route-mapper'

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
    lastL2ByL1: {} as Record<string, string>,
    contextualMenus: [] as MenuSection[],
    menuFetchSeq: 0,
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

    activeL2Tab(state): MenuTab | undefined {
      const target = (state.activeL2TabName || '').toLowerCase()
      if (!target) return undefined
      return this.activeSubtabs.find(s => s.tabName.toLowerCase() === target)
    },
  },

  actions: {
    async setRole(roleName: string) {
      this.activeRole = roleName.toUpperCase()
      await this.fetchNavigationForActiveRole()
    },

    setActiveL1Tab(tabName: string, preferredL2TabName?: string) {
      this.activeL1TabName = tabName
      const subtabs = this.activeSubtabs
      if (subtabs.length > 0) {
        const l1Key = tabName.toLowerCase()
        const remembered = preferredL2TabName || this.lastL2ByL1[l1Key]
        const chosen =
          (remembered && subtabs.find(s => s.tabName.toLowerCase() === remembered.toLowerCase())) ||
          subtabs[0]
        this.setActiveL2Tab(chosen.tabName)
      } else {
        this.activeL2TabName = ''
        this.fetchContextualMenus(tabName)
      }
    },

    async setActiveL2Tab(tabName: string) {
      this.activeL2TabName = tabName
      if (this.activeL1TabName && tabName) {
        this.lastL2ByL1[this.activeL1TabName.toLowerCase()] = tabName
      }
      await this.fetchContextualMenus(tabName, this.activeL1TabName)
    },

    /**
     * Atomically updates both L1 and L2 active tabs (e.g., from route synchronization)
     * without triggering intermediate fetches for subtabs[0].
     */
    async syncActiveTabs(l1TabName: string, l2TabName?: string) {
      const l1Changed = this.activeL1TabName.toLowerCase() !== l1TabName.toLowerCase()
      this.activeL1TabName = l1TabName
      const subtabs = this.activeSubtabs

      let resolvedL2 = ''
      if (l2TabName && subtabs.some(s => s.tabName.toLowerCase() === l2TabName.toLowerCase())) {
        resolvedL2 = subtabs.find(s => s.tabName.toLowerCase() === l2TabName.toLowerCase())!.tabName
      } else if (l2TabName && subtabs.length === 0) {
        resolvedL2 = l2TabName
      } else if (subtabs.length > 0) {
        const currentValid = subtabs.find(s => s.tabName.toLowerCase() === this.activeL2TabName.toLowerCase())
        const remembered = this.lastL2ByL1[l1TabName.toLowerCase()]
        const rememberedValid = remembered
          ? subtabs.find(s => s.tabName.toLowerCase() === remembered.toLowerCase())
          : undefined
        resolvedL2 = (currentValid || rememberedValid || subtabs[0]).tabName
      }

      const l2Changed = this.activeL2TabName.toLowerCase() !== resolvedL2.toLowerCase()
      this.activeL2TabName = resolvedL2
      if (resolvedL2) {
        this.lastL2ByL1[l1TabName.toLowerCase()] = resolvedL2
      }

      if (l1Changed || l2Changed || this.contextualMenus.length === 0) {
        await this.fetchContextualMenus(resolvedL2 || l1TabName, l1TabName)
      }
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
            .map(t => {
              const cleanParent = (t.parentTab && t.parentTab.toLowerCase() === 'pc') ? null : (t.parentTab || null)
              return {
                ...t,
                parentTab: cleanParent,
                tabHref: resolveTabRoute(t.tabName, t.tabHref, cleanParent),
                subtabs: (t.subtabs || [])
                  .filter(s => {
                    const sName = s.tabName.toLowerCase()
                    const sParent = (s.parentTab || '').toLowerCase()
                    return sName !== 'mobi' && sName !== 'pc' && sParent !== 'mobi' && !sName.startsWith('mobi_')
                  })
                  .map(s => {
                    const cleanSubParent = (s.parentTab && s.parentTab.toLowerCase() === 'pc') ? null : (s.parentTab || t.tabName)
                    return {
                      ...s,
                      parentTab: cleanSubParent,
                      tabHref: resolveTabRoute(s.tabName, s.tabHref, cleanSubParent),
                    }
                  }),
              }
            })
        }
        if (this.rootTabs.length > 0 && !this.rootTabs.some(t => t.tabName.toLowerCase() === this.activeL1TabName.toLowerCase())) {
          this.setActiveL1Tab(this.rootTabs[0].tabName)
        } else if (this.activeL1TabName) {
          const subtabs = this.activeSubtabs
          if (subtabs.length > 0 && !subtabs.some(s => s.tabName.toLowerCase() === this.activeL2TabName.toLowerCase())) {
            this.setActiveL2Tab(subtabs[0].tabName)
          } else {
            await this.fetchContextualMenus(this.activeL2TabName || this.activeL1TabName, this.activeL1TabName)
          }
        }
      } catch (err: any) {
        console.error('[stores/navigation] Failed to fetch navigation for role:', err?.message || err)
      } finally {
        this.isLoadingNavigation = false
      }
    },

    async fetchContextualMenus(tabName: string, parentTab?: string) {
      if (!tabName) {
        this.menuFetchSeq += 1
        this.contextualMenus = []
        return
      }
      const seq = ++this.menuFetchSeq
      this.isLoadingMenus = true
      try {
        if (typeof $fetch === 'function') {
          const parentQuery =
            parentTab && parentTab.toLowerCase() !== tabName.toLowerCase()
              ? `?parentTab=${encodeURIComponent(parentTab)}`
              : ''
          const data = await $fetch<MenuSection[]>(`/api/v1/navigation/menus/${encodeURIComponent(tabName)}${parentQuery}`)
          // Ignore stale out-of-order responses
          if (seq !== this.menuFetchSeq) return
          this.contextualMenus = (data || []).map(m => ({
            ...m,
            links: (m.links || []).map(l => ({
              ...l,
              linkUrl: resolveModernRoute(l.linkUrl),
            })),
          }))
        } else if (seq === this.menuFetchSeq) {
          this.contextualMenus = []
        }
      } catch (err: any) {
        console.error('[stores/navigation] Failed to fetch contextual menus:', err?.message || err)
        if (seq === this.menuFetchSeq) {
          this.contextualMenus = []
        }
      } finally {
        if (seq === this.menuFetchSeq) {
          this.isLoadingMenus = false
        }
      }
    },
  },
})
