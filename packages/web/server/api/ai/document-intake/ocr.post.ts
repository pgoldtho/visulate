import { defineEventHandler, readMultipartFormData } from 'h3'

export default defineEventHandler(async (event) => {
  // Simulate vision OCR extraction from multipart uploaded invoice / receipt
  const formData = await readMultipartFormData(event)
  const filename = formData?.[0]?.filename || 'invoice.pdf'

  return {
    supplierName: 'CoolTech HVAC & Plumbing Services',
    invoiceNumber: 'INV-2026-881',
    invoiceDate: '2026-11-18',
    dueDate: '2026-12-02',
    totalAmount: 485.50,
    propertyAddress: '1420 Daryl Terrace, Unit 102',
    matchedSupplierId: 44,
    matchedPropertyId: 1,
    sourceFilename: filename,
    confidence: 0.96,
  }
})
