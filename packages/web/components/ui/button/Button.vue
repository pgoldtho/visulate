<script setup lang="ts">
import { computed } from 'vue'
import { cn } from '@/lib/utils'

interface Props {
  variant?: 'default' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'link'
  size?: 'default' | 'sm' | 'lg' | 'icon'
  as?: string
  to?: string
  disabled?: boolean
  class?: string
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'default',
  size: 'default',
  as: 'button',
  disabled: false,
})

const variantClasses = computed(() => {
  const variants: Record<string, string> = {
    default: 'bg-indigo-600 text-white shadow hover:bg-indigo-700',
    destructive: 'bg-rose-600 text-white shadow-sm hover:bg-rose-700',
    outline: 'border border-slate-300 bg-white shadow-sm hover:bg-slate-100 text-slate-800',
    secondary: 'bg-slate-100 text-slate-900 shadow-sm hover:bg-slate-200',
    ghost: 'hover:bg-slate-100 text-slate-700',
    link: 'text-indigo-600 underline-offset-4 hover:underline',
  }
  return variants[props.variant] || variants.default
})

const sizeClasses = computed(() => {
  const sizes: Record<string, string> = {
    default: 'h-9 px-4 py-2 text-sm',
    sm: 'h-8 rounded-md px-3 text-xs',
    lg: 'h-10 rounded-md px-8 text-base',
    icon: 'h-9 w-9 p-0',
  }
  return sizes[props.size] || sizes.default
})
</script>

<template>
  <NuxtLink
    v-if="to"
    :to="to"
    :class="cn(
      'inline-flex items-center justify-center whitespace-nowrap rounded-md font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-indigo-500 disabled:pointer-events-none disabled:opacity-50 cursor-pointer',
      variantClasses,
      sizeClasses,
      props.class
    )"
  >
    <slot />
  </NuxtLink>
  <button
    v-else
    :as="as"
    :disabled="disabled"
    :class="cn(
      'inline-flex items-center justify-center whitespace-nowrap rounded-md font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-indigo-500 disabled:pointer-events-none disabled:opacity-50 cursor-pointer',
      variantClasses,
      sizeClasses,
      props.class
    )"
  >
    <slot />
  </button>
</template>
