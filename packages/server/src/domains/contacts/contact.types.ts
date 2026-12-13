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
  activeYn: 'Y' | 'N';
  propertyCount?: number;
  createdAt?: string;
  updatedAt?: string;
  /**
   * @deprecated Normalized to rnt_people and rnt_bu_suppliers in Migration 006.
   * Retained for backward-compatible payload shaping.
   */
  taxId?: string | null;
  contactName?: string | null;
  contactPhone?: string | null;
  contactEmail?: string | null;
  address1?: string | null;
  address2?: string | null;
  city?: string | null;
  state?: string | null;
  zipcode?: string | null;
}

export interface CreateBusinessUnitInput {
  businessName: string;
  parentBusinessId?: bigint | string | number | null;
  activeYn?: 'Y' | 'N';
  /**
   * @deprecated Normalized to rnt_people in Migration 006.
   */
  taxId?: string;
  contactName?: string;
  contactPhone?: string;
  contactEmail?: string;
  address1?: string;
  address2?: string;
  city?: string;
  state?: string;
  zipcode?: string;
}

export interface UpdateBusinessUnitInput {
  businessName?: string;
  parentBusinessId?: bigint | string | number | null;
  activeYn?: 'Y' | 'N';
}

export interface BusinessUnitPropertySummary {
  businessId: string;
  businessName: string;
  parentBusinessId: string | null;
  properties: Array<{
    id: string;
    address: string;
    name?: string;
  }>;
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

