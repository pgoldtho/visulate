import { defineEventHandler, readBody } from 'h3'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)

  return {
    success: true,
    paymentId: Math.floor(Math.random() * 10000) + 1,
    allocatedAmount: body?.amount || 0,
    tenantId: body?.tenantId,
    allocatedAt: new Date().toISOString(),
    ledgerTransactionId: Math.floor(Math.random() * 50000) + 1,
  }
})
