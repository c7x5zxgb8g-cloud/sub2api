<template>
  <div
    class="relative flex min-h-screen flex-col overflow-x-clip bg-[#F9F8F6] text-[#1D1D1D] dark:bg-[#0E0F11] dark:text-[#F5F5F2]"
  >
    <!-- Subtle Architectural 1px Drafting Grid -->
    <div class="pointer-events-none absolute inset-0 notfound-grid" aria-hidden="true"></div>

    <!-- Minimal Top Utility Bar -->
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
    <main class="relative z-10 flex flex-1 items-center justify-center px-4 py-12 sm:px-6">
      <div class="w-full max-w-xl">
        <div
          class="overflow-hidden rounded-xl border border-[#E7E5E0] bg-white dark:border-[#26292E] dark:bg-[#15171A]"
        >
          <div class="h-[2px] w-full bg-[#E86F2D] dark:bg-[#F07C3D]" aria-hidden="true"></div>
          <div class="px-6 py-10 text-center sm:px-10 sm:py-12">
            <!-- Brand + Status Code -->
            <div class="mb-6 flex items-center justify-center gap-3">
              <BrandLogo :src="siteLogo" :alt="siteName" size-class="h-10 w-10" />
              <span
                class="inline-flex items-center gap-2 rounded-full border border-[#E7E5E0] bg-[#F2F0EC] px-3 py-1 font-mono text-xs font-medium tracking-wider text-[#57534E] dark:border-[#26292E] dark:bg-[#1B1E23] dark:text-[#A1A1AA]"
              >
                <span class="h-1.5 w-1.5 rotate-45 bg-[#E86F2D] dark:bg-[#F07C3D]" aria-hidden="true"></span>
                {{ t('notFound.codeLabel') }}
              </span>
            </div>

            <!-- Architectural 404 Numeral -->
            <div
              class="mb-4 font-mono text-7xl font-semibold leading-none tracking-[-0.04em] tabular-nums text-[#1D1D1D] sm:text-8xl dark:text-[#F5F5F2]"
            >
              4<span class="text-[#E86F2D] dark:text-[#F07C3D]">0</span>4
            </div>

            <!-- Text Content -->
            <h1 class="mb-2.5 text-xl font-semibold tracking-tight text-[#1D1D1D] sm:text-2xl dark:text-[#F5F5F2]">
              {{ t('notFound.title') }}
            </h1>
            <p class="mx-auto mb-8 max-w-md text-sm leading-relaxed text-[#57534E] dark:text-[#A1A1AA]">
              {{ t('notFound.description') }}
            </p>

            <!-- Action Buttons -->
            <div class="flex flex-col justify-center gap-2.5 sm:flex-row sm:flex-wrap">
              <button
                type="button"
                @click="goBack"
                class="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[#E7E5E0] bg-white px-4 text-sm font-medium text-[#1D1D1D] transition-colors hover:bg-[#F2F0EC] dark:border-[#26292E] dark:bg-[#1B1E23] dark:text-[#F5F5F2] dark:hover:bg-[#26292E]"
              >
                <Icon name="arrowLeft" size="sm" />
                {{ t('notFound.goBack') }}
              </button>
              <router-link
                to="/home"
                class="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[#E7E5E0] bg-[#F2F0EC] px-4 text-sm font-medium text-[#1D1D1D] transition-colors hover:border-[#E86F2D] hover:text-[#C24E12] dark:border-[#26292E] dark:bg-[#1B1E23] dark:text-[#F5F5F2] dark:hover:border-[#F07C3D] dark:hover:text-[#F07C3D]"
              >
                <Icon name="home" size="sm" />
                {{ t('notFound.goHome') }}
              </router-link>
              <router-link
                to="/dashboard"
                class="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#1D1D1D] px-4 text-sm font-medium text-white transition-colors hover:bg-[#CF5A1C] dark:bg-[#F07C3D] dark:text-[#0E0F11] dark:hover:bg-[#E86F2D]"
              >
                {{ t('notFound.goDashboard') }}
              </router-link>
            </div>
          </div>
        </div>
      </div>
    </main>

    <!-- Footer -->
    <footer class="relative z-10 px-4 py-6 text-center text-xs text-[#57534E] dark:text-[#A1A1AA]">
      &copy; {{ currentYear }} {{ siteName }}. {{ t('home.footer.allRightsReserved') }}
    </footer>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { useAppStore } from '@/stores'
import { sanitizeUrl } from '@/utils/url'
import { useSiteColorMode } from '@/composables/useSiteTheme'
import BrandLogo from '@/components/common/BrandLogo.vue'
import LocaleSwitcher from '@/components/common/LocaleSwitcher.vue'
import Icon from '@/components/icons/Icon.vue'

const { t } = useI18n()
const router = useRouter()
const appStore = useAppStore()
const { isDark, toggle: toggleTheme } = useSiteColorMode()

const siteName = computed(() => appStore.siteName || '三人行')
const siteLogo = computed(() =>
  sanitizeUrl(appStore.siteLogo || '', { allowRelative: true, allowDataUrl: true })
)
const currentYear = computed(() => new Date().getFullYear())

function goBack(): void {
  router.back()
}
</script>

<style scoped>
.notfound-grid {
  background-image:
    linear-gradient(to right, rgba(29, 29, 29, 0.04) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(29, 29, 29, 0.04) 1px, transparent 1px);
  background-size: 48px 48px;
  mask-image: radial-gradient(ellipse 80% 70% at 50% 48%, #000 35%, transparent 100%);
  -webkit-mask-image: radial-gradient(ellipse 80% 70% at 50% 48%, #000 35%, transparent 100%);
}

:global(.dark) .notfound-grid {
  background-image:
    linear-gradient(to right, rgba(245, 245, 242, 0.045) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(245, 245, 242, 0.045) 1px, transparent 1px);
}
</style>
