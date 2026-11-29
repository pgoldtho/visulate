<script setup lang="ts">
import { cn } from '@/lib/utils'

const props = defineProps<{ class?: string }>()
</script>

<template>
  <thead :class="cn('[&_tr]:border-b border-slate-200 bg-slate-50/75', props.class)">
    <slot />
  </thead>
</template>
