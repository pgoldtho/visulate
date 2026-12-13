import { ref, computed } from 'vue'

// Minimal mock for Nuxt 3 auto-imports during Vitest execution
export const useRoute = () => ({
  path: '/',
  params: { id: '1' },
  query: {},
})

export const useAsyncData = async (key: string, fn: () => Promise<any>) => {
  const data = ref(await fn())
  const pending = ref(false)
  const refresh = async () => {
    pending.value = true
    data.value = await fn()
    pending.value = false
  }
  return { data, pending, refresh }
}

export const useFetch = async (url: any) => {
  const fn = typeof url === 'function' ? url : () => url
  return useAsyncData(String(fn()), () => (globalThis as any).$fetch(fn()))
}

export const navigateTo = (to: any) => Promise.resolve(to)

