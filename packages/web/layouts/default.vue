<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRoute } from '#imports'
import { usePropertiesStore } from '@/stores/properties'
import { useCopilotStore } from '@/stores/copilot'
import { useNavigationStore } from '@/stores/navigation'
import TransactionCopilotModal from '@/components/ai/TransactionCopilotModal.vue'
import {
  LayoutDashboard,
  Building2,
  Receipt,
  Scale,
  Sparkles,
  Menu,
  X,
  ChevronDown,
  LogOut,
  User,
} from 'lucide-vue-next'

const route = useRoute()
const propertiesStore = usePropertiesStore()
const copilotStore = useCopilotStore()
const navStore = useNavigationStore()

const isMobileNavOpen = ref(false)

onMounted(async () => {
  if (propertiesStore.businessUnits.length === 0) {
    await propertiesStore.fetchBusinessUnits()
  }
  await navStore.fetchRoles()
  await navStore.fetchNavigationForActiveRole()
})

const navLinks = [
  { name: 'Dashboard', path: '/', icon: LayoutDashboard },
  { name: 'Properties', path: '/properties', icon: Building2 },
  { name: 'Billing & AR', path: '/billing', icon: Receipt },
  { name: 'Trial Balance', path: '/accounting/trial-balance', icon: Scale },
  { name: 'AI Intake & Copilot', path: '/ai-assistant', icon: Sparkles },
]

function isCurrentRoute(path: string): boolean {
  if (path === '/') return route.path === '/'
  return route.path.startsWith(path)
}
</script>

<template>
  <div class="min-h-screen flex flex-col bg-slate-50">
    <!-- Top Global Header -->
    <header class="sticky top-0 z-40 flex h-16 w-full items-center justify-between border-b border-slate-200 bg-white px-4 md:px-8 shadow-xs">
      <div class="flex items-center space-x-4">
        <button
          type="button"
          class="inline-flex md:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-lg"
          @click="isMobileNavOpen = !isMobileNavOpen"
        >
          <Menu v-if="!isMobileNavOpen" class="h-6 w-6" />
          <X v-else class="h-6 w-6" />
        </button>

        <NuxtLink to="/" class="flex items-center space-x-2">
          <div class="h-8 w-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white font-bold text-lg shadow-sm">
            V
          </div>
          <span class="font-bold text-lg tracking-tight text-slate-900 hidden sm:inline">
            Visulate <span class="text-indigo-600 font-medium text-sm">Property Management</span>
          </span>
        </NuxtLink>

        <!-- Business Unit Switcher -->
        <div class="relative ml-4 pl-4 border-l border-slate-200 hidden md:flex items-center space-x-2">
          <span class="text-xs text-slate-500 font-medium uppercase">Portfolio:</span>
          <select
            :value="propertiesStore.selectedBusinessUnitId ?? ''"
            @change="(e: any) => propertiesStore.setBusinessUnit(e.target.value ? Number(e.target.value) : null)"
            class="text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border-0 rounded-md py-1.5 px-2.5 focus:ring-2 focus:ring-indigo-500 cursor-pointer"
          >
            <option value="" disabled>-- Select a Portfolio --</option>
            <option
              v-for="bu in propertiesStore.businessUnits"
              :key="bu.id"
              :value="bu.id"
            >
              {{ bu.name }}
            </option>
          </select>
        </div>
      </div>

      <!-- Right Header Actions -->
      <div class="flex items-center space-x-3">
        <!-- Quick Action: AI Copilot -->
        <button
          type="button"
          @click="copilotStore.openModal()"
          class="inline-flex items-center space-x-1.5 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 transition shadow-xs border border-indigo-200"
        >
          <Sparkles class="h-3.5 w-3.5 text-indigo-600" />
          <span class="hidden sm:inline">Transaction Copilot</span>
        </button>

        <!-- Role Persona Switcher (RBAC) -->
        <div class="hidden sm:flex items-center space-x-1.5 bg-slate-100 rounded-lg py-1 px-2.5 border border-slate-200">
          <span class="text-[10px] font-bold text-slate-500 uppercase">Role:</span>
          <select
            :value="navStore.activeRole"
            @change="(e: any) => navStore.setRole(e.target.value)"
            class="text-xs font-semibold text-indigo-700 bg-transparent border-0 focus:ring-0 cursor-pointer p-0"
          >
            <option v-for="r in navStore.availableRoles" :key="r.roleId" :value="r.roleName">
              {{ r.roleName }}
            </option>
          </select>
        </div>

        <!-- User Profile Pill -->
        <div class="flex items-center space-x-2 text-sm text-slate-700 bg-slate-100 py-1 px-2.5 rounded-full">
          <User class="h-4 w-4 text-slate-500" />
          <span class="text-xs font-medium">Property Admin</span>
        </div>
      </div>
    </header>

    <!-- Main Workspace Container -->
    <div class="flex-1 flex">
      <!-- Desktop Sidebar -->
      <aside class="hidden md:flex flex-col w-64 border-r border-slate-200 bg-white p-4 space-y-1">
        <div class="text-[11px] font-semibold text-slate-400 uppercase tracking-wider px-3 mb-2">
          Navigation
        </div>
        <NuxtLink
          v-for="item in navLinks"
          :key="item.path"
          :to="item.path"
          :class="[
            'flex items-center space-x-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
            isCurrentRoute(item.path)
              ? 'bg-indigo-50 text-indigo-700 font-semibold'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          ]"
        >
          <component :is="item.icon" class="h-4 w-4" />
          <span>{{ item.name }}</span>
        </NuxtLink>
      </aside>

      <!-- Mobile Dropdown Nav -->
      <div
        v-if="isMobileNavOpen"
        class="md:hidden fixed inset-x-0 top-16 z-30 bg-white border-b border-slate-200 p-4 space-y-2 shadow-lg"
      >
        <div class="mb-3">
          <label class="text-xs font-semibold text-slate-500 uppercase">Portfolio</label>
          <select
            :value="propertiesStore.selectedBusinessUnitId ?? ''"
            @change="(e: any) => { propertiesStore.setBusinessUnit(e.target.value ? Number(e.target.value) : null); isMobileNavOpen = false }"
            class="mt-1 w-full text-sm rounded-md border border-slate-300 p-2"
          >
            <option value="" disabled>-- Select a Portfolio --</option>
            <option
              v-for="bu in propertiesStore.businessUnits"
              :key="bu.id"
              :value="bu.id"
            >
              {{ bu.name }}
            </option>
          </select>
        </div>

        <NuxtLink
          v-for="item in navLinks"
          :key="item.path"
          :to="item.path"
          @click="isMobileNavOpen = false"
          :class="[
            'flex items-center space-x-3 rounded-lg px-3 py-2 text-sm font-medium',
            isCurrentRoute(item.path) ? 'bg-indigo-50 text-indigo-700 font-semibold' : 'text-slate-700'
          ]"
        >
          <component :is="item.icon" class="h-4 w-4" />
          <span>{{ item.name }}</span>
        </NuxtLink>
      </div>

      <!-- Main Content Stage -->
      <main class="flex-1 p-6 md:p-8 max-w-7xl mx-auto w-full">
        <slot />
      </main>
    </div>

    <!-- AI Transaction Copilot Modal -->
    <TransactionCopilotModal />
  </div>
</template>
