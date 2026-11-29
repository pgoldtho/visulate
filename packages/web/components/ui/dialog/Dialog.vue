<script setup lang="ts">
interface Props {
  open?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  open: false,
})

const emit = defineEmits<{
  (e: 'update:open', val: boolean): void
}>()
</script>

<template>
  <div v-if="open" class="relative z-50">
    <div class="fixed inset-0 bg-black/50 backdrop-blur-sm transition-opacity" @click="emit('update:open', false)" />
    <div class="fixed inset-0 z-50 overflow-y-auto">
      <div class="flex min-h-full items-center justify-center p-4 text-center">
        <slot />
      </div>
    </div>
  </div>
</template>
