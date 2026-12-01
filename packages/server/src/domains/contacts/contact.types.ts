export interface Person {
  peopleId: string;
  firstName: string;
  lastName: string;
  fullName: string;
  ssn?: string;
  taxId?: string;
  email?: string;
  phone1?: string;
  phone2?: string;
  address1?: string;
  address2?: string;
  city?: string;
  state?: string;
  zipcode?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePersonInput {
  firstName: string;
  lastName: string;
  email?: string;
  phone1?: string;
  phone2?: string;
  ssn?: string;
  taxId?: string;
  address1?: string;
  address2?: string;
  city?: string;
  state?: string;
  zipcode?: string;
  notes?: string;
}

export interface UpdatePersonInput {
  firstName?: string;
  lastName?: string;
  email?: string;
  phone1?: string;
  phone2?: string;
  ssn?: string;
  taxId?: string;
  address1?: string;
  address2?: string;
  city?: string;
  state?: string;
  zipcode?: string;
  notes?: string;
}

export interface TenantProfile {
  tenantId: string;
  peopleId: string;
  businessId: string;
  depositBalance: number;
  emergencyContact?: string;
  emergencyPhone?: string;
  employerName?: string;
  monthlyIncome?: number;
  status: 'PROSPECT' | 'ACTIVE' | 'PAST' | 'EVICTED';
  person?: Person;
  createdAt: string;
  updatedAt: string;
}

export interface CreateTenantInput {
  peopleId: bigint | string | number;
  businessId: bigint | string | number;
  depositBalance?: number;
  emergencyContact?: string;
  emergencyPhone?: string;
  employerName?: string;
  monthlyIncome?: number;
  status?: 'PROSPECT' | 'ACTIVE' | 'PAST' | 'EVICTED';
}

export interface BusinessUnit {
  businessId: string;
  parentBusinessId?: string | null;
  businessName: string;
  taxId?: string | null;
  contactName?: string | null;
  contactPhone?: string | null;
  contactEmail?: string | null;
  address1?: string | null;
  address2?: string | null;
  city?: string | null;
  state?: string | null;
  zipcode?: string | null;
  activeYn: 'Y' | 'N';
  propertyCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateBusinessUnitInput {
  businessName: string;
  parentBusinessId?: bigint | string | number | null;
  taxId?: string;
  contactName?: string;
  contactPhone?: string;
  contactEmail?: string;
  address1?: string;
  address2?: string;
  city?: string;
  state?: string;
  zipcode?: string;
  activeYn?: 'Y' | 'N';
}

export interface BusinessUnitHierarchyNode {
  businessId: string;
  parentBusinessId: string | null;
  businessName: string;
  levelBusiness: number;
  hierarchyPath: string[];
  rootPortfolioId: string;
  rootPortfolioName: string;
  activeYn: 'Y' | 'N';
  children?: BusinessUnitHierarchyNode[];
}

