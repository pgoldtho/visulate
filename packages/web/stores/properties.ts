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
  propertyCount?: number
  city?: string
  state?: string
}

export const usePropertiesStore = defineStore('properties', {
  state: () => ({
    selectedBusinessUnitId: null as number | null,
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
    setBusinessUnit(id: number | null) {
      this.selectedBusinessUnitId = id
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
      } catch (err: any) {
        console.error('[stores/properties] Failed to fetch business units:', err)
      } finally {
        this.isLoadingBusinessUnits = false
      }
    },

    async fetchProperties(businessId?: number) {
      const buId = businessId !== undefined ? businessId : this.selectedBusinessUnitId
      if (!buId) {
        this.properties = []
        return
      }
      this.isLoading = true
      this.error = null
      try {
        const data = await $fetch<PropertySummary[]>('/api/properties', {
          params: { businessId: buId },
        })
        this.properties = data || []
      } catch (err: any) {
        this.error = err?.data?.statusMessage || err?.message || 'Failed to fetch properties'
        this.properties = []
      } finally {
        this.isLoading = false
      }
    },
  },
})
