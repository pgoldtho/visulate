import { defineEventHandler, readBody, createError } from 'h3'
import { useRuntimeConfig } from '#imports'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const prompt = body?.prompt || ''
  if (!prompt.trim()) {
    throw createError({ statusCode: 400, statusMessage: 'Must provide prompt string.' })
  }

  const config = useRuntimeConfig()
  const backendUrl = config.apiBackendUrl || 'http://localhost:4004'

  try {
    const res = await fetch(`${backendUrl}/api/v1/ai/chat-transaction`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt,
        referenceDate: body?.referenceDate || new Date().toISOString().slice(0, 10),
        businessId: body?.businessId,
      }),
    })

    if (!res.ok) {
      throw createError({
        statusCode: res.status,
        statusMessage: `Copilot backend service error: HTTP ${res.status}`,
      })
    }

    const json = await res.json()
    if (json.card) {
      return {
        propertyId: Number(json.card.propertyId || 0),
        propertyName: json.card.propertyName || 'Property',
        unitName: json.card.unitName || 'Unit 1',
        tenantId: Number(json.card.tenantId || 0),
        tenantName: json.card.tenantName || 'Tenant',
        paymentDate: json.card.paymentDate || new Date().toISOString().slice(0, 10),
        amount: Number(json.card.amount || 0),
        paymentTypeId: Number(json.card.paymentTypeId || 1),
        confidence: Number(json.card.confidence || 0.9),
      }
    }

    throw createError({ statusCode: 422, statusMessage: 'Unable to extract transaction details from prompt.' })
  } catch (err: any) {
    if (err.statusCode) throw err
    console.error('[ai/transaction-copilot/parse] Error calling copilot service:', err?.message)
    throw createError({
      statusCode: 503,
      statusMessage: `AI Copilot service unavailable: ${err?.message || 'Server error'}`,
    })
  }
})
