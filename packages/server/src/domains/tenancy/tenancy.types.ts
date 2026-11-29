export interface TenancyAgreement {
  agreementId: string;
  unitId: string;
  tenantId?: string;
  agreementDate?: string;
  dateAvailable: string;
  startDate: string;
  endDate?: string;
  term: number;
  monthlyRent: number;
  amountPeriod: 'WEEK' | 'MONTH' | 'YEAR';
  deposit: number;
  lastMonth: number;
  discountAmount: number;
  discountType?: 'DISCOUNT' | 'FEE';
  discountPeriod: number;
  adPublishYn: 'Y' | 'N';
  status: 'DRAFT' | 'ACTIVE' | 'EXPIRED' | 'TERMINATED';
  createdAt: string;
  updatedAt: string;
}

export interface CreateTenancyAgreementInput {
  businessId: bigint | string | number;
  unitId: bigint | string | number;
  tenantId: bigint | string | number;
  startDate: string;
  endDate: string;
  monthlyRent: number;
  deposit: number;
  notes?: string;
  lastMonth?: number;
  agreementDate?: string;
}

export interface TenancyAgreementSummary {
  agreementId: string;
  unitId: string;
  propertyName: string;
  unitName: string;
  tenantName: string;
  startDate: string;
  endDate: string;
  monthlyRent: number;
  status: 'ACTIVE' | 'TERMINATED' | 'EXPIRED';
}

export interface AgreementAction {
  actionId: string;
  agreementId: string;
  actionDate: string;
  actionType: string;
  cost: number;
  recoverableYn: 'Y' | 'N';
  description?: string;
  createdBy?: string;
  createdAt: string;
}

export interface CreateAgreementActionInput {
  actionType: string;
  cost?: number;
  recoverableYn?: 'Y' | 'N';
  description?: string;
  createdBy?: bigint | string | number;
}
