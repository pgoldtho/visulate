import { defineStore } from 'pinia'

export interface PropertySummary {
  propertyId: number
  propertyName: string
  address: string
  unitCount: number
  occupiedUnits: number
  monthlyGrossRent: number
  occupancyRate: number
  businessUnitId: number
  city?: string
  state?: string
  zipcode?: string
  latitude?: number
  longitude?: number
  status?: string
}

export interface BusinessUnit {
  id: number
  name: string
  code: string
  parentBusinessId?: number | null
  propertyCount?: number
  city?: string
  state?: string
}

export const usePropertiesStore = defineStore('properties', {
  state: () => ({
    selectedBusinessUnitId: null as number | null,
    selectedPropertyId: null as number | null,
    businessUnits: [] as BusinessUnit[],
    properties: [] as PropertySummary[],
    isLoading: false,
    isLoadingBusinessUnits: false,
    searchQuery: '',
    error: null as string | null,
  }),

  getters: {
    selectedBusinessUnit(state): BusinessUnit | undefined {
      return state.businessUnits.find(bu => bu.id === state.selectedBusinessUnitId)
    },

    selectedProperty(state): PropertySummary | undefined {
      return state.properties.find(p => p.propertyId === state.selectedPropertyId)
    },

    descendantBusinessUnitIds(state): number[] {
      if (!state.selectedBusinessUnitId) return []
      const ids = [state.selectedBusinessUnitId]
      const addChildren = (parentId: number) => {
        const children = state.businessUnits.filter(bu => bu.parentBusinessId === parentId)
        for (const child of children) {
          if (!ids.includes(child.id)) {
            ids.push(child.id)
            addChildren(child.id)
          }
        }
      }
      addChildren(state.selectedBusinessUnitId)
      return ids
    },

    sidebarProperties(state): PropertySummary[] {
      if (!state.selectedBusinessUnitId) return state.properties
      const accessibleIds = this.descendantBusinessUnitIds
      return state.properties.filter(p =>
        p.businessUnitId === state.selectedBusinessUnitId || accessibleIds.includes(p.businessUnitId)
      )
    },

    sidebarPropertiesGrouped(state): Array<{ businessUnitId: number; businessUnitName: string; properties: PropertySummary[] }> {
      const list = this.sidebarProperties
      if (list.length === 0) return []

      const map = new Map<number, PropertySummary[]>()
      for (const p of list) {
        const buId = p.businessUnitId || state.selectedBusinessUnitId || 0
        const existing = map.get(buId) || []
        existing.push(p)
        map.set(buId, existing)
      }

      const result: Array<{ businessUnitId: number; businessUnitName: string; properties: PropertySummary[] }> = []
      for (const [buId, props] of map.entries()) {
        const bu = state.businessUnits.find(b => b.id === buId)
        const name = bu ? bu.name : `Portfolio #${buId}`
        const sorted = [...props].sort((a, b) => (a.propertyName || a.address).localeCompare(b.propertyName || b.address))
        result.push({
          businessUnitId: buId,
          businessUnitName: name,
          properties: sorted,
        })
      }
      result.sort((a, b) => a.businessUnitName.localeCompare(b.businessUnitName))
      return result
    },

    filteredProperties(state): PropertySummary[] {
      let result = state.properties
      if (state.selectedBusinessUnitId) {
        result = result.filter(p => p.businessUnitId === state.selectedBusinessUnitId)
      }
      if (state.searchQuery.trim()) {
        const q = state.searchQuery.toLowerCase().trim()
        result = result.filter(p =>
          p.propertyName.toLowerCase().includes(q) ||
          p.address.toLowerCase().includes(q)
        )
      }
      return result
    },

    totalOccupancyRate(state): number {
      const filtered = this.filteredProperties
      if (!filtered.length) return 0
      const totalUnits = filtered.reduce((sum, p) => sum + p.unitCount, 0)
      const occupied = filtered.reduce((sum, p) => sum + p.occupiedUnits, 0)
      return totalUnits > 0 ? Math.round((occupied / totalUnits) * 100) : 0
    },

    totalGrossRent(state): number {
      return this.filteredProperties.reduce((sum, p) => sum + p.monthlyGrossRent, 0)
    },
  },

  actions: {
    setSelectedPropertyId(id: number | null) {
      this.selectedPropertyId = id
    },

    setBusinessUnit(id: number | null) {
      this.selectedBusinessUnitId = id
      if (this.selectedPropertyId) {
        const exists = this.properties.some(p => p.propertyId === this.selectedPropertyId && (p.businessUnitId === id || this.descendantBusinessUnitIds.includes(p.businessUnitId)))
        if (!exists) {
          this.selectedPropertyId = null
        }
      }
    },

    setSearchQuery(query: string) {
      this.searchQuery = query
    },

    async fetchBusinessUnits() {
      this.isLoadingBusinessUnits = true
      try {
        const data = await $fetch<BusinessUnit[]>('/api/business-units')
        this.businessUnits = data || []
        if (this.businessUnits.length > 0) {
          const exists = this.businessUnits.some(bu => bu.id === this.selectedBusinessUnitId)
          if (!this.selectedBusinessUnitId || !exists) {
            this.selectedBusinessUnitId = this.businessUnits[0].id
          }
        }
        if (this.selectedBusinessUnitId) {
          await this.fetchProperties(this.selectedBusinessUnitId)
        }
      } catch (err: any) {
        console.error('[stores/properties] Failed to fetch business units:', err)
      } finally {
        this.isLoadingBusinessUnits = false
      }
    },

    async fetchProperties(businessId?: number) {
      const buId = businessId !== undefined ? businessId : this.selectedBusinessUnitId
      this.isLoading = true
      this.error = null
      try {
        const params: Record<string, any> = { limit: 200 }
        // If a parent portfolio BU has descendant child BUs, fetch across all BUs so
        // sidebarProperties / sidebarPropertiesGrouped can display child-BU properties.
        const hasChildUnits =
          buId !== null &&
          buId !== undefined &&
          this.businessUnits.some(bu => bu.parentBusinessId === buId)

        if (buId && !hasChildUnits) {
          params.businessId = buId
        }
        const data = await $fetch<PropertySummary[]>('/api/properties', { params })
        this.properties = data || []
        if (this.selectedPropertyId && !this.properties.some(p => p.propertyId === this.selectedPropertyId)) {
          this.selectedPropertyId = null
        }
      } catch (err: any) {
        this.error = err?.data?.statusMessage || err?.message || 'Failed to fetch properties'
        this.properties = []
      } finally {
        this.isLoading = false
      }
    },
  },
})
