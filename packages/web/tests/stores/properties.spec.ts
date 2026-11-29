import { describe, it, expect, beforeEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { usePropertiesStore } from '@/stores/properties'

describe('stores/properties.ts', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('initializes cleanly and allows setting business units and switching', () => {
    const store = usePropertiesStore()
    expect(store.businessUnits.length).toBe(0)
    expect(store.selectedBusinessUnitId).toBeNull()

    store.businessUnits = [
      { id: 1, name: 'Brevard Property Management LLC', code: 'BPM' },
      { id: 2, name: 'Space Coast Rentals Inc', code: 'SCR' },
    ]
    store.setBusinessUnit(1)
    expect(store.selectedBusinessUnitId).toBe(1)
    expect(store.selectedBusinessUnit?.name).toBe('Brevard Property Management LLC')

    store.setBusinessUnit(2)
    expect(store.selectedBusinessUnitId).toBe(2)
    expect(store.selectedBusinessUnit?.name).toBe('Space Coast Rentals Inc')
  })

  it('filters properties accurately by business unit and search query', () => {
    const store = usePropertiesStore()
    store.properties = [
      {
        propertyId: 1,
        propertyName: 'Daryl Terrace Apartments',
        address: '1420 Daryl Terrace, Melbourne, FL',
        unitCount: 16,
        occupiedUnits: 15,
        monthlyGrossRent: 22400,
        occupancyRate: 94,
        businessUnitId: 1,
      },
      {
        propertyId: 2,
        propertyName: 'Ocean Vista Condos',
        address: '320 Atlantic Ave, Cocoa Beach, FL',
        unitCount: 10,
        occupiedUnits: 10,
        monthlyGrossRent: 15000,
        occupancyRate: 100,
        businessUnitId: 1,
      },
      {
        propertyId: 3,
        propertyName: 'Palm Bay Executive Suites',
        address: '1050 Malabar Rd, Palm Bay, FL',
        unitCount: 20,
        occupiedUnits: 17,
        monthlyGrossRent: 25500,
        occupancyRate: 85,
        businessUnitId: 2,
      },
    ]

    // Under BU 1, should only return property 1 & 2
    store.setBusinessUnit(1)
    expect(store.filteredProperties.length).toBe(2)
    expect(store.filteredProperties.map(p => p.propertyId)).toEqual([1, 2])

    // Query filter
    store.setSearchQuery('daryl')
    expect(store.filteredProperties.length).toBe(1)
    expect(store.filteredProperties[0].propertyName).toBe('Daryl Terrace Apartments')

    // Occupancy rate rollup calculation
    store.setSearchQuery('')
    // Total units: 16 + 10 = 26; Occupied: 15 + 10 = 25; 25/26 = 96.15% -> 96%
    expect(store.totalOccupancyRate).toBe(96)
  })
})
