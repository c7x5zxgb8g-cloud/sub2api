<template>
  <header
    class="sticky top-0 z-30 border-b border-[#E7E5E0] bg-[#F9F8F6]/90 backdrop-blur-md dark:border-[#26292E] dark:bg-[#0E0F11]/90"
  >
    <div class="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
      <!-- Left: Brand Logo + Site Name -->
      <RouterLink
        to="/home"
        class="flex min-w-0 items-center gap-2.5 transition-opacity hover:opacity-80"
      >
        <template v-if="settings">
          <BrandLogo :src="siteLogo" :alt="siteName" size-class="h-8 w-8" />
          <span class="truncate text-base font-semibold tracking-tight text-[#1D1D1D] dark:text-[#F5F5F2]">
            {{ siteName }}
          </span>
        </template>
        <template v-else>
          <span
            class="h-8 w-8 flex-shrink-0 animate-pulse rounded-lg bg-[#E7E5E0] dark:bg-[#26292E]"
            aria-hidden="true"
          ></span>
          <span
            class="h-5 w-24 animate-pulse rounded bg-[#E7E5E0] dark:bg-[#26292E]"
            aria-hidden="true"
          ></span>
        </template>
      </RouterLink>

      <!-- Right: Locale + Theme + Auth Action -->
      <div class="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <LocaleSwitcher />
        <button
          type="button"
          @click="toggleTheme"
          class="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-[#57534E] transition-colors hover:border-[#E7E5E0] hover:bg-white hover:text-[#1D1D1D] dark:text-[#A1A1AA] dark:hover:border-[#26292E] dark:hover:bg-[#15171A] dark:hover:text-[#F5F5F2]"
          :title="isDark ? t('home.switchToLight') : t('home.switchToDark')"
          :aria-label="isDark ? t('home.switchToLight') : t('home.switchToDark')"
        >
          <Icon v-if="isDark" name="sun" size="md" />
          <Icon v-else name="moon" size="md" />
        </button>

        <RouterLink
          v-if="isAuthenticated"
          :to="backTarget"
          class="inline-flex flex-shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#1D1D1D] px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#CF5A1C] active:scale-[0.98] sm:px-4 dark:bg-[#F5F5F2] dark:text-[#1D1D1D] dark:hover:bg-[#F07C3D] dark:hover:text-[#0E0F11]"
        >
          {{ t('modelPlaza.nav.backToDashboard') }}
        </RouterLink>
        <RouterLink
          v-else
          :to="{ path: '/login', query: { redirect: '/model-plaza' } }"
          class="inline-flex flex-shrink-0 items-center justify-center whitespace-nowrap rounded-lg bg-[#1D1D1D] px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#CF5A1C] active:scale-[0.98] sm:px-4 dark:bg-[#F5F5F2] dark:text-[#1D1D1D] dark:hover:bg-[#F07C3D] dark:hover:text-[#0E0F11]"
        >
          {{ t('modelPlaza.nav.login') }}
        </RouterLink>
      </div>
    </div>
  </header>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { sanitizeUrl } from '@/utils/url'
import { useAppStore } from '@/stores/app'
import { useAuthStore } from '@/stores/auth'
import { useSiteColorMode } from '@/composables/useSiteTheme'
import BrandLogo from '@/components/common/BrandLogo.vue'
import LocaleSwitcher from '@/components/common/LocaleSwitcher.vue'
import Icon from '@/components/icons/Icon.vue'

const { t } = useI18n()
const appStore = useAppStore()
const authStore = useAuthStore()
const { isDark, toggle: toggleTheme } = useSiteColorMode()

const settings = computed(() => appStore.cachedPublicSettings)
const siteName = computed(() => settings.value?.site_name || '三人行')
const siteLogo = computed(() =>
  sanitizeUrl(settings.value?.site_logo || '', { allowRelative: true, allowDataUrl: true })
)
const isAuthenticated = computed(() => authStore.isAuthenticated)
const backTarget = computed(() => (authStore.isAdmin ? '/admin/dashboard' : '/dashboard'))
</script>
