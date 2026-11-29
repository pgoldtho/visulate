import {
  CopilotConfirmationCard,
  CopilotPromptInput,
  PropertyLookup,
  SupplierLookup,
  TenantLookup,
} from '../types/ai.types';
import { calculateSimilarity } from './document_intake.service';

export class TransactionCopilotService {
  private properties: PropertyLookup[];
  private tenants: TenantLookup[];
  private suppliers: SupplierLookup[];

  constructor(options?: {
    properties?: PropertyLookup[];
    tenants?: TenantLookup[];
    suppliers?: SupplierLookup[];
  }) {
    this.properties = options?.properties ?? [];
    this.tenants = options?.tenants ?? [];
    this.suppliers = options?.suppliers ?? [];
  }

  setContext(
    properties: PropertyLookup[],
    tenants: TenantLookup[],
    suppliers: SupplierLookup[]
  ): void {
    this.properties = properties;
    this.tenants = tenants;
    this.suppliers = suppliers;
  }

  /**
   * Conversational transaction resolution engine.
   * Example: "Daryl Terrace paid their rent on the 23rd"
   * Resolves entities, temporal dates, amounts, and generates confirmation card.
   */
  async parsePrompt(input: CopilotPromptInput): Promise<CopilotConfirmationCard> {
    const prompt = input.prompt.trim();
    const refDate = input.referenceDate ? new Date(input.referenceDate) : new Date();
    const validationErrors: string[] = [];

    // 1. Intent Detection
    const pLower = prompt.toLowerCase();
    let intent: CopilotConfirmationCard['intent'] = 'UNKNOWN';
    if (
      pLower.includes('paid rent') ||
      pLower.includes('paid their rent') ||
      pLower.includes('rent paid') ||
      pLower.includes('rent check') ||
      pLower.includes('received rent') ||
      pLower.includes('rent on') ||
      pLower.includes('rent for')
    ) {
      intent = 'RECORD_RENT_PAYMENT';
    } else if (
      pLower.includes('repair') ||
      pLower.includes('plumbing') ||
      pLower.includes('roofing') ||
      pLower.includes('bill') ||
      pLower.includes('expense') ||
      pLower.includes('paid to') ||
      pLower.includes('maintenance')
    ) {
      intent = 'RECORD_EXPENSE_BILL';
    } else if (pLower.includes('late fee') || pLower.includes('fee')) {
      intent = 'RECORD_TENANT_FEE';
    } else if (pLower.includes('paid') || pLower.includes('received')) {
      intent = 'RECORD_RENT_PAYMENT';
    }

    // 2. Temporal Date Resolution
    const paymentDate = this.resolveTemporalDate(prompt, refDate);

    // 3. Payment Method & Reference Extraction
    let paymentMethod = 'OTHER';
    let referenceNumber: string | undefined;

    const checkMatch = prompt.match(/check\s*(?:#|no\.?|num\.?)?\s*([0-9]+)/i);
    if (checkMatch && checkMatch[1]) {
      paymentMethod = 'CHECK';
      referenceNumber = checkMatch[1];
    } else if (pLower.includes('zelle')) {
      paymentMethod = 'ZELLE';
    } else if (pLower.includes('ach') || pLower.includes('direct deposit')) {
      paymentMethod = 'ACH';
    } else if (pLower.includes('cash')) {
      paymentMethod = 'CASH';
    }

    // 4. Entity Matching: Property, Unit & Tenant
    let matchedProperty: PropertyLookup | undefined;
    let highestPropScore = 0;
    for (const prop of this.properties) {
      const nameWithoutNumber = prop.name.replace(/^\d+[\s-]+/, '').trim();
      const addrWithoutNumber = prop.address1.replace(/^\d+[\s-]+/, '').trim();
      let score = Math.max(
        calculateSimilarity(prompt, prop.name),
        calculateSimilarity(prompt, prop.address1)
      );
      if (
        (nameWithoutNumber.length > 3 && pLower.includes(nameWithoutNumber.toLowerCase())) ||
        (addrWithoutNumber.length > 3 && pLower.includes(addrWithoutNumber.toLowerCase()))
      ) {
        score = Math.max(score, 0.90);
      }
      if (score > highestPropScore) {
        highestPropScore = score;
        matchedProperty = prop;
      }
    }

    // Find Tenant (either mentioned by name, or derived via property/unit)
    let matchedTenant: TenantLookup | undefined;
    let highestTenantScore = 0;
    for (const tenant of this.tenants) {
      let score = calculateSimilarity(prompt, tenant.fullName);
      const tLower = tenant.fullName.toLowerCase();
      if (pLower.includes(tLower)) {
        score = Math.max(score, 0.95);
      }
      if (score > highestTenantScore) {
        highestTenantScore = score;
        matchedTenant = tenant;
      }
    }

    // If property was matched with high confidence, link to its active tenant
    if (matchedProperty && highestPropScore >= 0.65) {
      const tenantForProperty = this.tenants.find(
        (t) => t.propertyId === matchedProperty?.propertyId
      );
      if (tenantForProperty && (!matchedTenant || highestTenantScore < 0.7)) {
        matchedTenant = tenantForProperty;
      }
    }

    // Find Supplier if intent is expense/bill
    let matchedSupplier: SupplierLookup | undefined;
    if (intent === 'RECORD_EXPENSE_BILL') {
      let highestSupplierScore = 0;
      for (const sup of this.suppliers) {
        const score = calculateSimilarity(prompt, sup.name);
        if (score > highestSupplierScore) {
          highestSupplierScore = score;
          matchedSupplier = sup;
        }
      }
    }

    // 5. Amount Extraction
    let amount = 0;
    const dollarMatch = prompt.match(/\$\s*([0-9]{1,3}(?:,[0-9]{3})+(?:\.[0-9]{2})?|[0-9]+(?:\.[0-9]{2})?)/);
    if (dollarMatch && dollarMatch[1]) {
      amount = parseFloat(dollarMatch[1].replace(/,/g, ''));
    } else {
      const amountMatch = prompt.match(/\b([0-9]{1,3}(?:,[0-9]{3})+(?:\.[0-9]{2})?|[0-9]+(?:\.[0-9]{2}))\b/);
      if (amountMatch && amountMatch[1]) {
        const rawNum = parseFloat(amountMatch[1].replace(/,/g, ''));
        const isDayOrCheck =
          prompt.includes(`on the ${rawNum}`) ||
          prompt.includes(`check #${rawNum}`) ||
          prompt.includes(`check ${rawNum}`);
        if (!isDayOrCheck && rawNum > 0) {
          amount = rawNum;
        }
      }
    }

    // Fallback to active lease monthly rent if rent payment prompt omitted amount
    if (amount === 0 && intent === 'RECORD_RENT_PAYMENT' && matchedTenant?.monthlyRent) {
      amount = matchedTenant.monthlyRent;
    }

    // 6. Confidence and Validation
    let confidence = 0.5;
    if (intent === 'RECORD_RENT_PAYMENT') {
      if (matchedProperty && matchedTenant && amount > 0) {
        confidence = 0.96;
      } else if (matchedProperty || matchedTenant) {
        confidence = 0.75;
      }
      if (!matchedProperty && !matchedTenant) {
        validationErrors.push('Could not identify property or tenant from prompt.');
      }
      if (amount <= 0) {
        validationErrors.push('Could not resolve payment amount.');
      }
    } else if (intent === 'RECORD_EXPENSE_BILL') {
      if (matchedSupplier && matchedProperty && amount > 0) {
        confidence = 0.94;
      } else if (matchedSupplier || matchedProperty) {
        confidence = 0.70;
      }
      if (!matchedSupplier) {
        validationErrors.push('Could not identify supplier/contractor from prompt.');
      }
      if (amount <= 0) {
        validationErrors.push('Could not resolve expense amount.');
      }
    } else {
      confidence = 0.3;
      validationErrors.push('Unrecognized prompt intent.');
    }

    const readyForCommit = validationErrors.length === 0 && confidence >= 0.85;

    // 7. Human-readable summary
    let summary = '';
    if (intent === 'RECORD_RENT_PAYMENT') {
      summary = `Record rent payment of $${amount.toFixed(2)} from ${
        matchedTenant?.fullName || 'Tenant'
      } for ${matchedProperty?.name || 'Property'}${
        matchedTenant?.unitNumber ? ` (${matchedTenant.unitNumber})` : ''
      } on ${paymentDate}.`;
    } else if (intent === 'RECORD_EXPENSE_BILL') {
      summary = `Record expense bill of $${amount.toFixed(2)} from ${
        matchedSupplier?.name || 'Supplier'
      } for ${matchedProperty?.name || 'Property'} on ${paymentDate}.`;
    } else {
      summary = `Unable to formulate transaction confirmation: ${prompt}`;
    }

    return {
      intent,
      action: intent,
      propertyId: matchedProperty?.propertyId,
      propertyName: matchedProperty?.name || matchedProperty?.address1,
      unitId: matchedTenant?.unitId,
      unitName: matchedTenant?.unitNumber || 'Unit 1',
      tenantId: matchedTenant?.tenantId,
      tenantName: matchedTenant?.fullName,
      supplierId: matchedSupplier?.supplierId,
      supplierName: matchedSupplier?.name,
      paymentDate,
      amount,
      paymentMethod,
      referenceNumber,
      confidence,
      summary,
      readyForCommit,
      validationErrors,
    };
  }

  /**
   * Resolves phrases like "on the 23rd", "yesterday", "Nov 23" relative to reference date.
   */
  private resolveTemporalDate(prompt: string, refDate: Date): string {
    const p = prompt.toLowerCase();
    const year = refDate.getFullYear();
    const month = refDate.getMonth(); // 0-indexed

    // "on the 23rd", "on the 5th", "on the 1st", "on the 22nd"
    const dayMatch = p.match(/\b(?:on\s+the\s+|on\s+)(\d{1,2})(?:st|nd|rd|th)?\b/);
    if (dayMatch && dayMatch[1]) {
      const day = parseInt(dayMatch[1], 10);
      if (day >= 1 && day <= 31) {
        const d = new Date(year, month, day);
        return d.toISOString().slice(0, 10);
      }
    }

    // "yesterday"
    if (p.includes('yesterday')) {
      const d = new Date(refDate);
      d.setDate(d.getDate() - 1);
      return d.toISOString().slice(0, 10);
    }

    // "today"
    if (p.includes('today')) {
      return refDate.toISOString().slice(0, 10);
    }

    // Month abbreviation + day: "nov 23", "december 1"
    const monthNames = [
      'jan', 'feb', 'mar', 'apr', 'may', 'jun',
      'jul', 'aug', 'sep', 'oct', 'nov', 'dec'
    ];
    for (let m = 0; m < monthNames.length; m++) {
      const reg = new RegExp(`\\b${monthNames[m]}[a-z]*\\s+(\\d{1,2})\\b`, 'i');
      const mMatch = prompt.match(reg);
      if (mMatch && mMatch[1]) {
        const day = parseInt(mMatch[1], 10);
        const d = new Date(year, m, day);
        return d.toISOString().slice(0, 10);
      }
    }

    return refDate.toISOString().slice(0, 10);
  }

  /**
   * Executes or simulates the database commit for a confirmed card.
   */
  async commitTransaction(
    card: CopilotConfirmationCard,
    dbClient?: any
  ): Promise<{ success: boolean; transactionId?: string | number; message: string }> {
    if (!card.readyForCommit) {
      return {
        success: false,
        message: `Transaction not ready for commit: ${card.validationErrors.join(', ')}`,
      };
    }

    const txId = `TX-${Date.now()}`;
    if (dbClient && typeof dbClient.query === 'function') {
      // Live database execution hook
      if (card.intent === 'RECORD_RENT_PAYMENT') {
        const res = await dbClient.query(
          `INSERT INTO rnt_payments (tenant_id, payment_date, amount, payment_method, comments)
           VALUES ($1, $2, $3, $4, $5) RETURNING payment_id`,
          [card.tenantId, card.paymentDate, card.amount, card.paymentMethod, card.summary]
        );
        return {
          success: true,
          transactionId: res.rows[0]?.payment_id || txId,
          message: `Rent payment posted successfully for ${card.tenantName}.`,
        };
      }
    }

    return {
      success: true,
      transactionId: txId,
      message: `Transaction ${card.action} validated and staged for posting: ${card.summary}`,
    };
  }
}
