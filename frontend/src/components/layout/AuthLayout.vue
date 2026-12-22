<template>
  <div
    class="relative flex min-h-screen flex-col overflow-x-clip bg-[#F9F8F6] text-[#1D1D1D] dark:bg-[#0E0F11] dark:text-[#F5F5F2]"
  >
    <!-- Subtle Architectural 1px Drafting Grid -->
    <div
      class="pointer-events-none absolute inset-0 auth-grid"
      aria-hidden="true"
    ></div>

    <!-- Top Utility Bar -->
    <header
      class="relative z-20 border-b border-[#E7E5E0]/80 bg-[#F9F8F6]/90 backdrop-blur-md dark:border-[#26292E]/80 dark:bg-[#0E0F11]/90"
    >
      <div class="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <router-link
          to="/home"
          class="flex min-w-0 items-center gap-2.5 transition-opacity hover:opacity-80"
        >
          <BrandLogo :src="siteLogo" :alt="siteName" size-class="h-8 w-8" />
          <span class="truncate text-base font-semibold tracking-tight text-[#1D1D1D] dark:text-[#F5F5F2]">
            {{ siteName }}
          </span>
        </router-link>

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
        </div>
      </div>
    </header>

    <!-- Main Content -->
    <main class="relative z-10 flex flex-1 items-center justify-center px-4 py-10 sm:px-6 sm:py-14">
      <div class="w-full max-w-md">
        <!-- Brand Header -->
        <div class="mb-7 text-center">
          <template v-if="settingsLoaded">
            <router-link
              to="/home"
              class="mb-4 inline-flex items-center justify-center transition-opacity hover:opacity-85"
            >
              <BrandLogo :src="siteLogo" :alt="siteName" size-class="h-12 w-12" />
            </router-link>
            <h1 class="mb-1.5 text-2xl font-semibold tracking-[-0.025em] text-[#1D1D1D] sm:text-[1.75rem] dark:text-[#F5F5F2]">
              {{ siteName }}
            </h1>
            <p class="text-sm text-[#57534E] dark:text-[#A1A1AA]">
              {{ siteSubtitle }}
            </p>
          </template>
          <template v-else>
            <div class="mx-auto mb-4 h-12 w-12 animate-pulse rounded-lg bg-[#E7E5E0] dark:bg-[#26292E]" aria-hidden="true"></div>
            <div class="mx-auto mb-2 h-7 w-28 animate-pulse rounded bg-[#E7E5E0] dark:bg-[#26292E]" aria-hidden="true"></div>
            <div class="mx-auto h-4 w-56 animate-pulse rounded bg-[#E7E5E0] dark:bg-[#26292E]" aria-hidden="true"></div>
          </template>
        </div>

        <!-- Architectural Card Container -->
        <div
          class="overflow-hidden rounded-xl border border-[#E7E5E0] bg-white shadow-[0_1px_2px_rgba(29,29,29,0.04),0_8px_24px_rgba(29,29,29,0.03)] dark:border-[#26292E] dark:bg-[#15171A] dark:shadow-none"
        >
          <div class="h-[2px] w-full bg-[#E86F2D] dark:bg-[#F07C3D]" aria-hidden="true"></div>
          <div class="p-6 sm:p-8">
            <slot />
          </div>
        </div>

        <!-- Footer Links -->
        <div class="mt-6 text-center text-sm text-[#57534E] dark:text-[#A1A1AA]">
          <slot name="footer" />
        </div>
      </div>
    </main>

    <!-- Copyright Footer -->
    <footer class="relative z-10 px-4 py-6 text-center text-xs text-[#57534E] dark:text-[#A1A1AA]">
      &copy; {{ currentYear }} {{ siteName }}. {{ t('home.footer.allRightsReserved') }}
    </footer>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAppStore } from '@/stores'
import { sanitizeUrl } from '@/utils/url'
import { useSiteColorMode } from '@/composables/useSiteTheme'
import BrandLogo from '@/components/common/BrandLogo.vue'
import LocaleSwitcher from '@/components/common/LocaleSwitcher.vue'
import Icon from '@/components/icons/Icon.vue'

const { t } = useI18n()
const appStore = useAppStore()
const { isDark, toggle: toggleTheme } = useSiteColorMode()

const siteName = computed(() => appStore.siteName || '三人行')
const siteLogo = computed(() =>
  sanitizeUrl(appStore.siteLogo || '', { allowRelative: true, allowDataUrl: true })
)
const siteSubtitle = computed(
  () => appStore.cachedPublicSettings?.site_subtitle || t('home.enterprise.heroSubtitleFallback')
)
const settingsLoaded = computed(() => appStore.publicSettingsLoaded)
const currentYear = computed(() => new Date().getFullYear())

onMounted(() => {
  appStore.fetchPublicSettings()
})
</script>

<style scoped>
.auth-grid {
  background-image:
    linear-gradient(to right, rgba(29, 29, 29, 0.04) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(29, 29, 29, 0.04) 1px, transparent 1px);
  background-size: 48px 48px;
  mask-image: radial-gradient(ellipse 80% 70% at 50% 42%, #000 35%, transparent 100%);
  -webkit-mask-image: radial-gradient(ellipse 80% 70% at 50% 42%, #000 35%, transparent 100%);
}

:global(.dark) .auth-grid {
  background-image:
    linear-gradient(to right, rgba(245, 245, 242, 0.045) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(245, 245, 242, 0.045) 1px, transparent 1px);
}
</style>
