import { defineEventHandler, readBody } from 'h3'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)

  return {
    success: true,
    billId: Math.floor(Math.random() * 10000) + 1,
    invoiceNumber: body?.invoiceNumber || 'INV-999',
    totalAmount: body?.totalAmount || 0,
    postedAt: new Date().toISOString(),
  }
})
