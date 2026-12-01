import { defineStore } from 'pinia'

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

export const useNavigationStore = defineStore('navigation', {
  state: () => ({
    activeRole: 'MANAGER' as string,
    availableRoles: [] as UserRole[],
    tabs: [] as MenuTab[],
    isLoadingRoles: false,
    isLoadingNavigation: false,
    error: null as string | null,
  }),

  getters: {
    rootTabs(state): MenuTab[] {
      return state.tabs.filter(t => !t.parentTab)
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

    async fetchRoles() {
      this.isLoadingRoles = true
      try {
        const data = await $fetch<UserRole[]>('/api/v1/navigation/roles')
        this.availableRoles = data || []
      } catch (err: any) {
        console.error('[stores/navigation] Failed to fetch roles:', err)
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
        const data = await $fetch<MenuTab[]>(`/api/v1/navigation/tabs?role=${this.activeRole}`)
        this.tabs = data || []
      } catch (err: any) {
        console.error('[stores/navigation] Failed to fetch navigation for role:', err)
      } finally {
        this.isLoadingNavigation = false
      }
    },
  },
})
