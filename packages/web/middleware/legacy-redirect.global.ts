import { defineNuxtRouteMiddleware, navigateTo } from '#imports'
import { resolveModernRoute } from '@/utils/route-mapper'

export default defineNuxtRouteMiddleware((to) => {
  const path = to.path

  // If visiting a legacy .php path directly, redirect to modern Nuxt route
  if (path.includes('.php')) {
    const modernRoute = resolveModernRoute(to.fullPath)
    if (modernRoute !== '#' && modernRoute !== path) {
      return navigateTo(modernRoute, { redirectCode: 301 })
    }
  }
})
