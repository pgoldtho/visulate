<script setup lang="ts">
import { cn } from '@/lib/utils'

const props = defineProps<{ class?: string }>()
</script>

<template>
  <tr :class="cn('border-b border-slate-200 transition-colors hover:bg-slate-50/50 data-[state=selected]:bg-slate-100', props.class)">
    <slot />
  </tr>
</template>
