import { describe, it, expect, beforeEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { usePropertiesStore } from '@/stores/properties'

describe('pages/properties directory and portfolio aggregation', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('aggregates portfolio metrics across units and handles search filtering', () => {
    const store = usePropertiesStore()
    store.businessUnits = [
      { id: 20, name: 'Ring Properties', code: 'RING', parentBusinessId: null, propertyCount: 2 },
      { id: 32, name: 'Ring - Westside Rentals', code: 'RWR', parentBusinessId: 20, propertyCount: 1 },
      { id: 38, name: 'Ring - Beachfront LLC', code: 'RBL', parentBusinessId: 20, propertyCount: 1 },
    ]

    store.properties = [
      {
        propertyId: 101,
        propertyName: 'Daryl Terrace Complex',
        address: '1420 Daryl Terrace, Melbourne, FL 32901',
        unitCount: 12,
        occupiedUnits: 12,
        monthlyGrossRent: 18000,
        occupancyRate: 100,
        businessUnitId: 32,
        city: 'Melbourne',
        state: 'FL',
        latitude: 28.0836,
        longitude: -80.6081,
      },
      {
        propertyId: 102,
        propertyName: 'Atlantic Palms Beachfront',
        address: '220 Ocean Beach Blvd, Cocoa Beach, FL 32931',
        unitCount: 8,
        occupiedUnits: 6,
        monthlyGrossRent: 16000,
        occupancyRate: 75,
        businessUnitId: 38,
        city: 'Cocoa Beach',
        state: 'FL',
        latitude: 28.3200,
        longitude: -80.6076,
      },
    ]

    // All properties loaded
    expect(store.properties.length).toBe(2)

    // Select child portfolio 32
    store.setBusinessUnit(32)
    expect(store.filteredProperties.length).toBe(1)
    expect(store.filteredProperties[0].propertyName).toBe('Daryl Terrace Complex')
    expect(store.totalOccupancyRate).toBe(100)
    expect(store.totalGrossRent).toBe(18000)

    // Select child portfolio 38
    store.setBusinessUnit(38)
    expect(store.filteredProperties.length).toBe(1)
    expect(store.filteredProperties[0].propertyName).toBe('Atlantic Palms Beachfront')
    expect(store.totalOccupancyRate).toBe(75)
    expect(store.totalGrossRent).toBe(16000)

    // Global view (business unit null)
    store.setBusinessUnit(null)
    expect(store.filteredProperties.length).toBe(2)
    // Total units = 20, occupied = 18 -> 18/20 = 90%
    expect(store.totalOccupancyRate).toBe(90)
    expect(store.totalGrossRent).toBe(34000)

    // Search query filtering
    store.setSearchQuery('cocoa')
    expect(store.filteredProperties.length).toBe(1)
    expect(store.filteredProperties[0].city).toBe('Cocoa Beach')
  })

  it('supports left menu property switching within selected business unit (PHP left.tpl parity)', () => {
    const store = usePropertiesStore()
    store.businessUnits = [
      { id: 20, name: 'Ring Properties', code: 'RING', parentBusinessId: null, propertyCount: 2 },
      { id: 32, name: 'Ring - Westside Rentals', code: 'RWR', parentBusinessId: 20, propertyCount: 1 },
      { id: 38, name: 'Ring - Beachfront LLC', code: 'RBL', parentBusinessId: 20, propertyCount: 1 },
    ]

    store.properties = [
      {
        propertyId: 101,
        propertyName: 'Daryl Terrace Complex',
        address: '1420 Daryl Terrace, Melbourne, FL 32901',
        unitCount: 12,
        occupiedUnits: 12,
        monthlyGrossRent: 18000,
        occupancyRate: 100,
        businessUnitId: 32,
      },
      {
        propertyId: 102,
        propertyName: 'Atlantic Palms Beachfront',
        address: '220 Ocean Beach Blvd, Cocoa Beach, FL 32931',
        unitCount: 8,
        occupiedUnits: 6,
        monthlyGrossRent: 16000,
        occupancyRate: 75,
        businessUnitId: 38,
      },
    ]

    // Initially no property selected
    expect(store.selectedPropertyId).toBeNull()
    expect(store.selectedProperty).toBeUndefined()

    // Select master portfolio 20 (which includes descendant units 32 and 38)
    store.selectedBusinessUnitId = 20
    expect(store.descendantBusinessUnitIds).toContain(20)
    expect(store.descendantBusinessUnitIds).toContain(32)
    expect(store.descendantBusinessUnitIds).toContain(38)
    expect(store.sidebarProperties.length).toBe(2)

    // Verify properties grouped by business unit matching PHP Menu3 / left.tpl
    const grouped = store.sidebarPropertiesGrouped
    expect(grouped.length).toBe(2)
    expect(grouped.some(g => g.businessUnitId === 32 && g.properties.length === 1)).toBe(true)
    expect(grouped.some(g => g.businessUnitId === 38 && g.properties.length === 1)).toBe(true)

    // User switches to property 101 via left menu
    store.setSelectedPropertyId(101)
    expect(store.selectedPropertyId).toBe(101)
    expect(store.selectedProperty?.propertyName).toBe('Daryl Terrace Complex')

    // User switches to property 102 via left menu
    store.setSelectedPropertyId(102)
    expect(store.selectedPropertyId).toBe(102)
    expect(store.selectedProperty?.propertyName).toBe('Atlantic Palms Beachfront')

    // Filter to child portfolio 32 only
    store.selectedBusinessUnitId = 32
    expect(store.sidebarProperties.length).toBe(1)
    expect(store.sidebarProperties[0].propertyId).toBe(101)
  })
})
