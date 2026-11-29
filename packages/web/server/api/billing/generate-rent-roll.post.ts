import { defineEventHandler, readBody } from 'h3'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const period = body?.period || '2026-11'

  return {
    success: true,
    period,
    chargesGenerated: 42,
    totalAmount: 62450.00,
    generatedAt: new Date().toISOString(),
  }
})
