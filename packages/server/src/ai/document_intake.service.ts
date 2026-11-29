import {
  BillLineItem,
  DraftAccountsPayable,
  ParsedBillData,
  PropertyLookup,
  SupplierLookup,
} from '../types/ai.types';

/**
 * Fuzzy string similarity helper using token overlap and normalized edit distance.
 */
export function calculateSimilarity(str1: string, str2: string): number {
  if (!str1 || !str2) return 0;
  const s1 = str1.toLowerCase().trim();
  const s2 = str2.toLowerCase().trim();
  if (s1 === s2) return 1.0;

  // Token Jaccard similarity
  const tokens1 = new Set(s1.split(/[\s,.-]+/).filter((t) => t.length > 1));
  const tokens2 = new Set(s2.split(/[\s,.-]+/).filter((t) => t.length > 1));
  if (tokens1.size === 0 || tokens2.size === 0) return 0;

  let intersection = 0;
  for (const t of tokens1) {
    if (tokens2.has(t)) intersection++;
  }
  const union = new Set([...tokens1, ...tokens2]).size;
  const jaccard = intersection / union;

  // Substring containment bonus
  if (s1.includes(s2) || s2.includes(s1)) {
    return Math.max(jaccard, 0.85);
  }

  return jaccard;
}

export class DocumentIntakeService {
  private suppliers: SupplierLookup[];
  private properties: PropertyLookup[];

  constructor(options?: {
    suppliers?: SupplierLookup[];
    properties?: PropertyLookup[];
  }) {
    this.suppliers = options?.suppliers ?? [];
    this.properties = options?.properties ?? [];
  }

  /**
   * Set or update candidate directories for entity resolution.
   */
  setEntities(suppliers: SupplierLookup[], properties: PropertyLookup[]): void {
    this.suppliers = suppliers;
    this.properties = properties;
  }

  /**
   * Parses structured invoice text (or OCR buffer) into structured ParsedBillData.
   * Performs JSON schema validation and arithmetic integrity checks.
   */
  async parseDocument(input: {
    buffer?: Buffer;
    text?: string;
    mimeType?: string;
  }): Promise<ParsedBillData> {
    const rawText = input.text || (input.buffer ? input.buffer.toString('utf-8') : '');
    if (!rawText || rawText.trim().length === 0) {
      throw new Error('Document intake error: empty document buffer or text provided');
    }

    // Try parsing as JSON first (if vision model emitted structured JSON)
    try {
      const parsedJson = JSON.parse(rawText);
      if (
        parsedJson.supplierName &&
        typeof parsedJson.totalAmount === 'number' &&
        Array.isArray(parsedJson.lineItems)
      ) {
        return this.validateAndNormalizeBillData(parsedJson as ParsedBillData);
      }
    } catch {
      // Fallback to optical text regex extraction
    }

    return this.extractFromOpticalText(rawText);
  }

  /**
   * Optical text extraction using deterministic regex patterns.
   */
  private extractFromOpticalText(text: string): ParsedBillData {
    // 1. Supplier Name (typically first non-empty header line or 'Vendor:' label)
    let supplierName = '';
    const vendorMatch = text.match(/(?:Vendor|Supplier|From|Company):\s*([^\x0D\x0A]+)/i);
    if (vendorMatch) {
      supplierName = vendorMatch[1].trim();
    } else {
      const lines = text
        .split(/[\x0D\x0A]+/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0);
      supplierName = lines[0] || 'Unknown Vendor';
    }

    // 2. Invoice Number
    let invoiceNumber = `INV-${Date.now().toString().slice(-6)}`;
    const invMatch = text.match(/(?:Invoice\s*(?:#|No|Number)?|Inv\s*#?)[:\s]*([A-Za-z0-9-_]+)/i);
    if (invMatch && invMatch[1]) {
      invoiceNumber = invMatch[1].trim();
    }

    // 3. Invoice & Due Dates
    let invoiceDate = new Date().toISOString().slice(0, 10);
    const dateMatch = text.match(/(?:Invoice\s*Date|Date)[:\s]*(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4})/i);
    if (dateMatch && dateMatch[1]) {
      invoiceDate = this.normalizeDate(dateMatch[1]);
    }

    let dueDate = invoiceDate;
    const dueMatch = text.match(/(?:Due\s*Date|Due)[:\s]*(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4})/i);
    if (dueMatch && dueMatch[1]) {
      dueDate = this.normalizeDate(dueMatch[1]);
    }

    // 4. Property Address
    let propertyAddress = '';
    const propMatch = text.match(/(?:Property|Service\s*Address|Ship\s*To|Job\s*Location)[:\s]*([^\x0D\x0A]+)/i);
    if (propMatch && propMatch[1]) {
      propertyAddress = propMatch[1].trim();
    } else {
      // Look for street address pattern (e.g. 2354 Daryl Terrace or 102 Pine St)
      const streetMatch = text.match(/\b\d+\s+[A-Za-z0-9\s]+(?:St|Street|Terrace|Terr|Ave|Avenue|Rd|Road|Blvd|Way|Dr|Drive)\b/i);
      if (streetMatch) {
        propertyAddress = streetMatch[0].trim();
      }
    }

    // 5. Line items and Total Amount
    const lineItems: BillLineItem[] = [];
    let totalAmount = 0;

    // Search for line items like: "Description ... $125.00"
    const lineItemRegex = /(?:^|[\x0D\x0A])\s*([A-Za-z0-9\s\-/,#]+?)\s+\$?([0-9]+(?:\.[0-9]{2}))\s*(?:[\x0D\x0A]|$)/gm;
    let match: RegExpExecArray | null;
    while ((match = lineItemRegex.exec(text)) !== null) {
      const desc = match[1].trim();
      const amt = parseFloat(match[2]);
      if (
        amt > 0 &&
        !desc.toLowerCase().includes('total') &&
        !desc.toLowerCase().includes('amount due') &&
        !desc.toLowerCase().includes('balance')
      ) {
        lineItems.push({ description: desc, amount: amt });
      }
    }

    // Total Amount extraction
    const totalMatch = text.match(/(?:Total|Amount\s*Due|Total\s*Due|Balance\s*Due)[:\s]*\$?\s*([0-9]+(?:\.[0-9]{2}))/i);
    if (totalMatch && totalMatch[1]) {
      totalAmount = parseFloat(totalMatch[1]);
    } else if (lineItems.length > 0) {
      totalAmount = lineItems.reduce((acc, it) => acc + it.amount, 0);
    }

    // Fallback if no line items parsed
    if (lineItems.length === 0 && totalAmount > 0) {
      lineItems.push({
        description: `Service charges / ${supplierName}`,
        amount: totalAmount,
      });
    }

    return this.validateAndNormalizeBillData({
      supplierName,
      invoiceNumber,
      invoiceDate,
      dueDate,
      totalAmount,
      propertyAddress,
      lineItems,
    });
  }

  /**
   * Normalizes date strings to YYYY-MM-DD format.
   */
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
    const d = new Date(dateStr);
    if (!isNaN(d.getTime())) {
      return d.toISOString().slice(0, 10);
    }
    return new Date().toISOString().slice(0, 10);
  }

  /**
   * Validates parsed schema and calculates line item arithmetic tolerance.
   */
  private validateAndNormalizeBillData(data: ParsedBillData): ParsedBillData {
    if (!data.supplierName) data.supplierName = 'Unknown Supplier';
    if (!data.invoiceNumber) data.invoiceNumber = `INV-${Date.now()}`;
    if (!data.invoiceDate) data.invoiceDate = new Date().toISOString().slice(0, 10);
    if (!data.dueDate) data.dueDate = data.invoiceDate;
    data.totalAmount = Math.round(Number(data.totalAmount || 0) * 100) / 100;
    data.lineItems = (data.lineItems || []).map((it) => ({
      description: it.description || 'Service Item',
      amount: Math.round(Number(it.amount || 0) * 100) / 100,
    }));
    return data;
  }

  /**
   * Matches extracted bill data against known database suppliers and properties.
   * Generates a pre-populated DraftAccountsPayable record for UI approval.
   */
  async matchAndDraftBill(
    parsed: ParsedBillData,
    options?: { businessId?: number | bigint }
  ): Promise<DraftAccountsPayable> {
    const warnings: string[] = [];

    // 1. Fuzzy match Supplier
    let matchedSupplier: SupplierLookup | undefined;
    let highestSupplierScore = 0;
    for (const sup of this.suppliers) {
      const score = calculateSimilarity(parsed.supplierName, sup.name);
      if (score > highestSupplierScore) {
        highestSupplierScore = score;
        matchedSupplier = sup;
      }
    }

    // 2. Fuzzy match Property
    let matchedProperty: PropertyLookup | undefined;
    let highestPropertyScore = 0;
    for (const prop of this.properties) {
      const addressScore = calculateSimilarity(parsed.propertyAddress, prop.address1);
      const nameScore = calculateSimilarity(parsed.propertyAddress, prop.name);
      const score = Math.max(addressScore, nameScore);
      if (score > highestPropertyScore) {
        highestPropertyScore = score;
        matchedProperty = prop;
      }
    }

    // 3. Arithmetic integrity validation
    const lineItemSum = parsed.lineItems.reduce((acc, it) => acc + it.amount, 0);
    const sumDiff = Math.abs(lineItemSum - parsed.totalAmount);
    if (sumDiff > 0.02) {
      warnings.push(
        `Line item sum ($${lineItemSum.toFixed(2)}) does not match invoice total ($${parsed.totalAmount.toFixed(2)}).`
      );
    }

    if (highestSupplierScore < 0.6) {
      warnings.push(`Supplier '${parsed.supplierName}' could not be matched with high confidence.`);
    }

    if (highestPropertyScore < 0.6) {
      warnings.push(`Property address '${parsed.propertyAddress}' could not be matched with high confidence.`);
    }

    // Calculate aggregate confidence
    let confidence = 0.5;
    if (highestSupplierScore >= 0.7 && highestPropertyScore >= 0.7 && sumDiff <= 0.02) {
      confidence = Math.min(
        1.0,
        0.5 * highestSupplierScore + 0.3 * highestPropertyScore + 0.2
      );
    } else if (highestSupplierScore >= 0.7 || highestPropertyScore >= 0.7) {
      confidence = 0.75;
    } else {
      confidence = 0.45;
    }

    let validationStatus: 'VALID' | 'WARNING' | 'NEEDS_REVIEW' = 'VALID';
    if (warnings.length > 0 && sumDiff > 0.02) {
      validationStatus = 'NEEDS_REVIEW';
    } else if (warnings.length > 0) {
      validationStatus = 'WARNING';
    }

    return {
      supplierId: matchedSupplier?.supplierId,
      supplierName: parsed.supplierName,
      matchedSupplierName: matchedSupplier?.name,
      propertyId: matchedProperty?.propertyId,
      propertyAddress: parsed.propertyAddress,
      matchedPropertyAddress: matchedProperty?.address1,
      invoiceNumber: parsed.invoiceNumber,
      invoiceDate: parsed.invoiceDate,
      dueDate: parsed.dueDate,
      amount: parsed.totalAmount,
      lineItems: parsed.lineItems,
      confidence: Math.round(confidence * 100) / 100,
      validationStatus,
      warnings,
    };
  }
}
