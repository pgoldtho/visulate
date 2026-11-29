/**
 * AI Intake, Payment Matching & Copilot Type Definitions
 * Adheres to SOW Section 3.4, TDD Section 5, and WP-05 Specification
 */

export interface BillLineItem {
  description: string;
  amount: number;
}

export interface ParsedBillData {
  supplierName: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  totalAmount: number;
  propertyAddress: string;
  lineItems: BillLineItem[];
}

export interface DraftAccountsPayable {
  supplierId?: number | bigint;
  supplierName: string;
  matchedSupplierName?: string;
  propertyId?: number | bigint;
  propertyAddress: string;
  matchedPropertyAddress?: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  amount: number;
  lineItems: BillLineItem[];
  confidence: number;
  validationStatus: 'VALID' | 'WARNING' | 'NEEDS_REVIEW';
  warnings: string[];
}

export interface SupplierLookup {
  supplierId: number | bigint;
  name: string;
  taxId?: string;
  phone?: string;
  email?: string;
}

export interface UnitLookup {
  unitId: number | bigint;
  unitNumber: string;
  monthlyRent?: number;
}

export interface PropertyLookup {
  propertyId: number | bigint;
  name: string;
  address1: string;
  city: string;
  state?: string;
  zipcode?: string;
  units?: UnitLookup[];
}

export interface TenantLookup {
  tenantId: number | bigint;
  peopleId?: number | bigint;
  fullName: string;
  unitId?: number | bigint;
  unitNumber?: string;
  propertyId?: number | bigint;
  propertyName?: string;
  monthlyRent: number;
  outstandingBalance?: number;
  phone?: string;
  email?: string;
}

export interface PaymentNotificationInput {
  rawText: string;
  amount?: number;
  date?: string;
  sender?: string;
  referenceNumber?: string;
}

export interface PaymentMatchResult {
  rawNotification: string;
  tenantId?: number | bigint;
  tenantName: string;
  matchedTenantName?: string;
  propertyId?: number | bigint;
  propertyName?: string;
  unitId?: number | bigint;
  unitName?: string;
  paymentDate: string;
  amount: number;
  expectedAmount?: number;
  discrepancyType: 'EXACT_MATCH' | 'PARTIAL_PAYMENT' | 'OVERPAYMENT' | 'UNMATCHED_TENANT';
  recommendedAction: 'ALLOCATE_FULL' | 'ALLOCATE_PARTIAL' | 'FLAG_FOR_REVIEW';
  confidence: number;
  allocationDraft?: {
    tenantId: number | bigint;
    amount: number;
    paymentType: string;
    memo: string;
  };
}

export interface CopilotPromptInput {
  prompt: string;
  referenceDate?: string;
  businessId?: number | bigint;
}

export interface CopilotConfirmationCard {
  intent: 'RECORD_RENT_PAYMENT' | 'RECORD_EXPENSE_BILL' | 'RECORD_TENANT_FEE' | 'UNKNOWN';
  action: string;
  propertyId?: number | bigint;
  propertyName?: string;
  unitId?: number | bigint;
  unitName?: string;
  tenantId?: number | bigint;
  tenantName?: string;
  supplierId?: number | bigint;
  supplierName?: string;
  paymentDate: string;
  amount: number;
  paymentMethod: string;
  referenceNumber?: string;
  confidence: number;
  summary: string;
  readyForCommit: boolean;
  validationErrors: string[];
}

export interface YardiRow {
  propertyCode?: string;
  propertyName?: string;
  unitCode: string;
  tenantCode?: string;
  tenantName: string;
  date: string;
  transactionType: string;
  description: string;
  chargeAmount: number;
  paymentAmount: number;
  balance?: number;
}

export interface YardiIngestionRecord {
  businessId: number | bigint;
  propertyId?: number | bigint;
  unitId?: number | bigint;
  tenantId?: number | bigint;
  agreementId?: number | bigint;
  date: string;
  arRecord?: {
    amount: number;
    dueDate: string;
    description: string;
    paymentTypeId: number;
  };
  paymentRecord?: {
    amount: number;
    paymentDate: string;
    paymentMethod: string;
  };
  allocationRecord?: {
    amount: number;
  };
  ledgerEntries: Array<{
    description: string;
    amount: number;
    debitAccount: number;
    creditAccount: number;
    entryDate: string;
    transactionType: string;
  }>;
}

export interface YardiIngestionSummary {
  totalRows: number;
  processedRows: number;
  matchedTenants: number;
  unmatchedTenants: number;
  totalCharges: number;
  totalPayments: number;
  endingBalance: number;
  generatedRecords: {
    arCharges: number;
    payments: number;
    allocations: number;
    ledgerEntries: number;
  };
}
