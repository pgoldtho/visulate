import {
  PaymentMatchResult,
  PaymentNotificationInput,
  TenantLookup,
} from '../types/ai.types';
import { calculateSimilarity } from './document_intake.service';

export class PaymentMatcherService {
  private tenants: TenantLookup[];

  constructor(options?: { tenants?: TenantLookup[] }) {
    this.tenants = options?.tenants ?? [];
  }

  setTenants(tenants: TenantLookup[]): void {
    this.tenants = tenants;
  }

  /**
   * Matches raw bank, Zelle, or check notifications to active tenants and rent amounts.
   */
  async matchPayment(
    notification: PaymentNotificationInput
  ): Promise<PaymentMatchResult> {
    const raw = notification.rawText || '';

    // 1. Extract payment amount
    let amount = notification.amount ?? 0;
    if (!amount) {
      const amtMatch = raw.match(/\$?\s*([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]{2})|[0-9]+(?:\.[0-9]{2}))/);
      if (amtMatch && amtMatch[1]) {
        amount = parseFloat(amtMatch[1].replace(/,/g, ''));
      }
    }

    // 2. Extract payment date
    let paymentDate = notification.date || new Date().toISOString().slice(0, 10);
    const dateMatch = raw.match(/(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4})/);
    if (!notification.date && dateMatch && dateMatch[1]) {
      paymentDate = this.normalizeDate(dateMatch[1]);
    }

    // 3. Extract sender / tenant name candidate
    let senderCandidate = notification.sender || '';
    if (!senderCandidate) {
      // Look for Zelle patterns: "Zelle from <NAME> memo:"
      const zelleMatch = raw.match(/Zelle\s+(?:transfer\s+)?from\s+([^:;\x0D\x0A]+?)(?:\s+memo:|\s*[-–]|\s+\$|\s+ref)/i);
      if (zelleMatch && zelleMatch[1]) {
        senderCandidate = zelleMatch[1].trim();
      } else {
        // ACH credit: "ACH CREDIT <ADDRESS/NAME> ..."
        const achMatch = raw.match(/ACH\s+(?:CREDIT|DEP)\s+(.+?)(?:\s+\$?[0-9]+(?:\.[0-9]{2})|\s*$)/i);
        if (achMatch && achMatch[1]) {
          senderCandidate = achMatch[1].trim();
        } else {
          senderCandidate = raw;
        }
      }
    }

    // 4. Fuzzy match against Tenant Directory
    let matchedTenant: TenantLookup | undefined;
    let highestScore = 0;
    const rawLower = raw.toLowerCase();

    for (const tenant of this.tenants) {
      let nameScore = calculateSimilarity(senderCandidate, tenant.fullName);

      // Check first initial + last name (e.g. "J Smith" for "John Smith") or last name in senderCandidate / raw
      const nameParts = tenant.fullName.trim().split(/\s+/);
      const lastName = nameParts[nameParts.length - 1];
      const initialAndLast = (nameParts[0][0] + ' ' + lastName).toLowerCase();
      const senderLower = senderCandidate.toLowerCase();
      if (rawLower.includes(initialAndLast) || senderLower.includes(initialAndLast)) {
        nameScore = Math.max(nameScore, 0.85);
      } else if (lastName.length > 2 && (rawLower.includes(lastName.toLowerCase()) || senderLower.includes(lastName.toLowerCase()))) {
        nameScore = Math.max(nameScore, 0.50);
      }
      
      // Bonus if unit number is present in raw text
      let unitBonus = 0;
      if (tenant.unitNumber && rawLower.includes(tenant.unitNumber.toLowerCase())) {
        unitBonus = 0.2;
      }
      
      // Bonus if property name is present
      let propertyBonus = 0;
      if (tenant.propertyName) {
        const propLower = tenant.propertyName.toLowerCase();
        if (rawLower.includes(propLower)) {
          propertyBonus = 0.2;
        } else {
          const prefix = propLower.replace(/\s+(multi-family|apartments?|condos?|villas?|townhomes?|homes?)$/i, '').trim();
          if (prefix.length > 3 && rawLower.includes(prefix)) {
            propertyBonus = 0.2;
          }
        }
      }

      const totalScore = Math.min(1.0, nameScore + unitBonus + propertyBonus);
      if (totalScore > highestScore) {
        highestScore = totalScore;
        matchedTenant = tenant;
      }
    }

    // 5. Compare amounts against expected monthly rent / outstanding balance
    const expected = matchedTenant?.monthlyRent || matchedTenant?.outstandingBalance;
    let discrepancyType: PaymentMatchResult['discrepancyType'] = 'UNMATCHED_TENANT';
    let recommendedAction: PaymentMatchResult['recommendedAction'] = 'FLAG_FOR_REVIEW';
    let confidence = highestScore;

    if (matchedTenant && highestScore >= 0.65) {
      if (expected && Math.abs(amount - expected) < 0.01) {
        discrepancyType = 'EXACT_MATCH';
        recommendedAction = 'ALLOCATE_FULL';
        confidence = Math.max(confidence, 0.96);
      } else if (expected && amount < expected) {
        discrepancyType = 'PARTIAL_PAYMENT';
        recommendedAction = 'ALLOCATE_PARTIAL';
        confidence = Math.max(confidence, 0.90);
      } else if (expected && amount > expected) {
        discrepancyType = 'OVERPAYMENT';
        recommendedAction = 'FLAG_FOR_REVIEW';
        confidence = Math.max(confidence, 0.88);
      } else {
        discrepancyType = 'EXACT_MATCH';
        recommendedAction = 'ALLOCATE_FULL';
      }
    } else {
      confidence = Math.min(confidence, 0.40);
    }

    return {
      rawNotification: raw,
      tenantId: matchedTenant?.tenantId,
      tenantName: senderCandidate,
      matchedTenantName: matchedTenant?.fullName,
      propertyId: matchedTenant?.propertyId,
      propertyName: matchedTenant?.propertyName,
      unitId: matchedTenant?.unitId,
      unitName: matchedTenant?.unitNumber,
      paymentDate,
      amount,
      expectedAmount: expected,
      discrepancyType,
      recommendedAction,
      confidence: Math.round(confidence * 100) / 100,
      allocationDraft: matchedTenant
        ? {
            tenantId: matchedTenant.tenantId,
            amount,
            paymentType: 'RENT',
            memo: `Smart matched payment: ${raw.slice(0, 80)}`,
          }
        : undefined,
    };
  }

  /**
   * Batch process multiple bank statement or notification rows.
   */
  async batchMatch(
    notifications: PaymentNotificationInput[]
  ): Promise<PaymentMatchResult[]> {
    const results: PaymentMatchResult[] = [];
    for (const notif of notifications) {
      results.push(await this.matchPayment(notif));
    }
    return results;
  }

  private normalizeDate(dateStr: string): string {
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
    const parts = dateStr.split('/');
    if (parts.length === 3) {
      const month = parts[0].padStart(2, '0');
      const day = parts[1].padStart(2, '0');
      let year = parts[2];
      if (year.length === 2) year = `20${year}`;
      return `${year}-${month}-${day}`;
    }
    return new Date().toISOString().slice(0, 10);
  }
}
