export interface GeoPoint {
  type: 'Point';
  coordinates: [number, number]; // [longitude, latitude]
}

export interface Property {
  propertyId: string;
  businessId: string;
  name?: string;
  address1: string;
  address2?: string;
  city: string;
  state: string;
  zipcode: string;
  units: number;
  datePurchased?: string;
  purchasePrice?: number;
  landValue?: number;
  depreciationTerm: number;
  yearBuilt?: number;
  buildingSize?: number;
  lotSize?: number;
  dateSold?: string;
  saleAmount?: number;
  noteYn: 'Y' | 'N';
  status: 'CANDIDATE' | 'ACTIVE' | 'SOLD' | 'REJECTED';
  description?: string;
  propId?: string;
  geom?: GeoPoint | null;
  createdAt: string;
  updatedAt: string;
  unitCount?: number;
  occupiedUnits?: number;
  monthlyGrossRent?: number;
  occupancyRate?: number;
}

export interface CreatePropertyInput {
  businessId: bigint | string | number;
  name?: string;
  address1: string;
  address2?: string;
  city: string;
  state?: string;
  zipcode: string;
  units: number;
  datePurchased?: string;
  purchasePrice?: number;
  landValue?: number;
  depreciationTerm?: number;
  yearBuilt?: number;
  buildingSize?: number;
  lotSize?: number;
  description?: string;
  propId?: bigint | string | number;
  latitude?: number;
  longitude?: number;
}

export interface UpdatePropertyInput {
  name?: string;
  address1?: string;
  address2?: string;
  city?: string;
  state?: string;
  zipcode?: string;
  units?: number;
  datePurchased?: string;
  purchasePrice?: number;
  landValue?: number;
  depreciationTerm?: number;
  yearBuilt?: number;
  buildingSize?: number;
  lotSize?: number;
  dateSold?: string;
  saleAmount?: number;
  noteYn?: 'Y' | 'N';
  status?: 'CANDIDATE' | 'ACTIVE' | 'SOLD' | 'REJECTED';
  description?: string;
  propId?: bigint | string | number;
  latitude?: number;
  longitude?: number;
}

export interface PropertyFilter {
  status?: string;
  minLng?: number;
  minLat?: number;
  maxLng?: number;
  maxLat?: number;
  limit?: number;
  offset?: number;
}

export interface PropertyUnit {
  unitId: string;
  propertyId: string;
  unitName: string;
  beds?: number;
  baths?: number;
  sqFt?: number;
  targetRent?: number;
  status: 'VACANT' | 'OCCUPIED' | 'RENOVATION' | 'INACTIVE';
  description?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateUnitInput {
  unitName: string;
  beds?: number;
  baths?: number;
  sqFt?: number;
  targetRent?: number;
  status?: 'VACANT' | 'OCCUPIED' | 'RENOVATION' | 'INACTIVE';
  description?: string;
}

export interface UpdateUnitInput {
  unitName?: string;
  beds?: number;
  baths?: number;
  sqFt?: number;
  targetRent?: number;
  status?: 'VACANT' | 'OCCUPIED' | 'RENOVATION' | 'INACTIVE';
  description?: string;
}
