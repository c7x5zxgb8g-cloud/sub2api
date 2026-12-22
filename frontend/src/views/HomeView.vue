<template>
  <!-- Custom Home Content: Full Page Mode -->
  <div v-if="hasHomeContent" class="min-h-screen">
    <!-- iframe mode -->
    <iframe
      v-if="isHomeContentUrl"
      :src="homeContent.trim()"
      class="h-screen w-full border-0"
      allowfullscreen
    ></iframe>
    <!-- HTML mode - SECURITY: homeContent is admin-only setting, XSS risk is acceptable -->
    <div v-else v-html="homeContent"></div>
  </div>

  <!-- Compact Home Page -->
  <div
    v-else-if="compactHomeEnabled"
    data-testid="compact-home"
    class="landing-font flex min-h-screen flex-col bg-[#F9F8F6] text-[#1D1D1D] dark:bg-[#0E0F11] dark:text-[#F5F5F2]"
  >
    <header
      class="border-b border-[#E7E5E0] bg-[#F9F8F6]/95 px-4 py-3.5 backdrop-blur-sm sm:px-6 dark:border-[#26292E] dark:bg-[#0E0F11]/95"
    >
      <nav class="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 sm:gap-4">
        <div class="flex min-w-0 flex-1 items-center gap-2.5">
          <BrandLogo :src="siteLogo" :alt="siteName" size-class="h-9 w-9" />
          <span class="min-w-0 truncate text-base font-semibold tracking-[-0.02em]">
            {{ siteName }}
          </span>
        </div>
        <div class="flex max-w-full shrink-0 flex-wrap items-center justify-end gap-2">
          <LocaleSwitcher />
          <a
            v-if="docUrl"
            :href="docUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#E7E5E0] bg-white text-[#57534E] transition-colors hover:border-[#1D1D1D] hover:text-[#1D1D1D] dark:border-[#26292E] dark:bg-[#15171A] dark:text-[#A1A1AA] dark:hover:border-[#52525B] dark:hover:text-[#F5F5F2]"
            :title="t('home.viewDocs')"
          >
            <Icon name="book" size="sm" />
          </a>
          <router-link
            v-if="showModelPlazaEntry"
            to="/model-plaza"
            class="flex h-9 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium text-[#57534E] transition-colors hover:bg-[#F2F0EC] hover:text-[#1D1D1D] dark:text-[#A1A1AA] dark:hover:bg-[#1B1E23] dark:hover:text-[#F5F5F2]"
            :title="t('nav.modelPlaza')"
          >
            <Icon name="grid" size="sm" />
            <span class="hidden sm:inline">{{ t('nav.modelPlaza') }}</span>
          </router-link>
          <router-link
            v-if="showPublicTransitEntry"
            to="/public/transit"
            class="flex h-9 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium text-[#57534E] transition-colors hover:bg-[#F2F0EC] hover:text-[#1D1D1D] dark:text-[#A1A1AA] dark:hover:bg-[#1B1E23] dark:hover:text-[#F5F5F2]"
            :title="t('publicTransit.nav')"
          >
            <Icon name="globe" size="sm" />
            <span class="hidden sm:inline">{{ t('publicTransit.nav') }}</span>
          </router-link>
          <button
            type="button"
            class="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#E7E5E0] bg-white text-[#57534E] transition-colors hover:border-[#1D1D1D] hover:text-[#1D1D1D] dark:border-[#26292E] dark:bg-[#15171A] dark:text-[#A1A1AA] dark:hover:border-[#52525B] dark:hover:text-[#F5F5F2]"
            :title="isDark ? t('home.switchToLight') : t('home.switchToDark')"
            @click="toggleTheme"
          >
            <Icon v-if="isDark" name="sun" size="sm" />
            <Icon v-else name="moon" size="sm" />
          </button>
          <router-link
            :to="isAuthenticated ? dashboardPath : '/login'"
            class="inline-flex h-9 shrink-0 items-center justify-center rounded-md bg-[#1D1D1D] px-4 text-sm font-medium text-[#F9F8F6] transition-colors hover:bg-[#333330] dark:bg-[#F5F5F2] dark:text-[#0E0F11] dark:hover:bg-[#E7E5E0]"
          >
            {{ isAuthenticated ? t('home.dashboard') : t('home.login') }}
          </router-link>
        </div>
      </nav>
    </header>

    <main class="drafting-grid flex min-w-0 flex-1 items-center justify-center px-4 py-16 sm:px-6">
      <div
        class="w-full min-w-0 max-w-xl rounded-lg border border-[#E7E5E0] bg-white px-6 py-12 text-center sm:px-10 dark:border-[#26292E] dark:bg-[#15171A]"
      >
        <div class="mb-6 flex justify-center">
          <BrandLogo :src="siteLogo" :alt="siteName" size-class="h-16 w-16" />
        </div>
        <h1
          class="[overflow-wrap:anywhere] text-3xl font-bold tracking-[-0.025em] text-[#1D1D1D] md:text-4xl dark:text-[#F5F5F2]"
        >
          {{ siteName }}
        </h1>
        <p
          class="mt-3 whitespace-pre-wrap [overflow-wrap:anywhere] text-base leading-relaxed text-[#57534E] dark:text-[#A1A1AA]"
        >
          {{ siteSubtitle }}
        </p>
        <router-link
          :to="isAuthenticated ? dashboardPath : '/login'"
          class="mt-8 inline-flex h-10 items-center justify-center gap-2 rounded-md bg-[#E86F2D] px-6 text-sm font-medium text-white transition-colors hover:bg-[#CF5A1C]"
        >
          <span>{{ isAuthenticated ? t('home.goToDashboard') : t('home.login') }}</span>
          <Icon name="arrowRight" size="sm" />
        </router-link>
      </div>
    </main>

    <footer
      class="min-w-0 border-t border-[#E7E5E0] px-4 py-5 text-center text-xs text-[#57534E] [overflow-wrap:anywhere] sm:px-6 dark:border-[#26292E] dark:text-[#A1A1AA]"
    >
      &copy; {{ currentYear }} {{ siteName }}
    </footer>
  </div>

  <!-- Default Enterprise Home Page -->
  <div
    v-else
    class="landing-font flex min-h-screen flex-col overflow-x-clip bg-[#F9F8F6] text-[#1D1D1D] dark:bg-[#0E0F11] dark:text-[#F5F5F2]"
  >
    <!-- Sticky Architectural Header -->
    <header
      class="sticky top-0 z-30 border-b border-[#E7E5E0]/90 bg-[#F9F8F6]/92 backdrop-blur-md dark:border-[#26292E]/90 dark:bg-[#0E0F11]/92"
    >
      <nav
        class="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8"
      >
        <!-- Brand -->
        <div class="flex min-w-0 items-center gap-2.5">
          <BrandLogo :src="siteLogo" :alt="siteName" size-class="h-8 w-8" />
          <span
            class="truncate text-[17px] font-semibold tracking-[-0.02em] text-[#1D1D1D] dark:text-[#F5F5F2]"
          >
            {{ siteName }}
          </span>
          <span
            class="hidden shrink-0 items-center rounded-sm border border-[#E7E5E0] bg-white px-2 py-0.5 font-mono text-[10px] font-medium tracking-[0.08em] text-[#57534E] sm:inline-flex dark:border-[#26292E] dark:bg-[#15171A] dark:text-[#A1A1AA]"
          >
            ENTERPRISE API
          </span>
        </div>

        <!-- Desktop Links -->
        <div class="hidden items-center gap-1 md:flex">
          <router-link
            v-if="showModelPlazaEntry"
            to="/model-plaza"
            class="rounded-md px-3 py-1.5 text-sm font-medium text-[#57534E] transition-colors hover:bg-[#F2F0EC] hover:text-[#1D1D1D] dark:text-[#A1A1AA] dark:hover:bg-[#1B1E23] dark:hover:text-[#F5F5F2]"
          >
            {{ t('nav.modelPlaza') }}
          </router-link>
          <router-link
            v-if="showPublicTransitEntry"
            to="/public/transit"
            class="rounded-md px-3 py-1.5 text-sm font-medium text-[#57534E] transition-colors hover:bg-[#F2F0EC] hover:text-[#1D1D1D] dark:text-[#A1A1AA] dark:hover:bg-[#1B1E23] dark:hover:text-[#F5F5F2]"
          >
            {{ t('publicTransit.nav') }}
          </router-link>
          <router-link
            to="/key-usage"
            class="rounded-md px-3 py-1.5 text-sm font-medium text-[#57534E] transition-colors hover:bg-[#F2F0EC] hover:text-[#1D1D1D] dark:text-[#A1A1AA] dark:hover:bg-[#1B1E23] dark:hover:text-[#F5F5F2]"
          >
            {{ t('home.enterprise.keyUsageNav') }}
          </router-link>
          <a
            v-if="docUrl"
            :href="docUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-sm font-medium text-[#57534E] transition-colors hover:bg-[#F2F0EC] hover:text-[#1D1D1D] dark:text-[#A1A1AA] dark:hover:bg-[#1B1E23] dark:hover:text-[#F5F5F2]"
          >
            <span>{{ t('home.docs') }}</span>
            <Icon name="externalLink" size="xs" />
          </a>
        </div>

        <!-- Utility Actions -->
        <div class="flex shrink-0 items-center gap-2">
          <LocaleSwitcher />

          <button
            type="button"
            class="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#E7E5E0] bg-white text-[#57534E] transition-colors hover:border-[#1D1D1D] hover:text-[#1D1D1D] dark:border-[#26292E] dark:bg-[#15171A] dark:text-[#A1A1AA] dark:hover:border-[#52525B] dark:hover:text-[#F5F5F2]"
            :title="isDark ? t('home.switchToLight') : t('home.switchToDark')"
            @click="toggleTheme"
          >
            <Icon v-if="isDark" name="sun" size="sm" />
            <Icon v-else name="moon" size="sm" />
          </button>

          <router-link
            v-if="isAuthenticated"
            :to="dashboardPath"
            class="inline-flex h-9 shrink-0 items-center gap-2 rounded-md bg-[#1D1D1D] px-3 text-sm font-medium text-[#F9F8F6] transition-colors hover:bg-[#333330] dark:bg-[#F5F5F2] dark:text-[#0E0F11] dark:hover:bg-[#E7E5E0]"
          >
            <span
              class="flex h-5 w-5 items-center justify-center rounded-sm bg-[#E86F2D] text-[10px] font-semibold text-white"
            >
              {{ userInitial }}
            </span>
            <span class="hidden sm:inline">{{ t('home.dashboard') }}</span>
          </router-link>
          <router-link
            v-else
            to="/login"
            class="inline-flex h-9 shrink-0 items-center justify-center rounded-md bg-[#1D1D1D] px-3.5 text-sm font-medium text-[#F9F8F6] transition-colors hover:bg-[#333330] dark:bg-[#F5F5F2] dark:text-[#0E0F11] dark:hover:bg-[#E7E5E0]"
          >
            {{ t('home.login') }}
          </router-link>

          <button
            type="button"
            class="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#E7E5E0] bg-white text-[#57534E] transition-colors hover:border-[#1D1D1D] hover:text-[#1D1D1D] md:hidden dark:border-[#26292E] dark:bg-[#15171A] dark:text-[#A1A1AA] dark:hover:border-[#52525B] dark:hover:text-[#F5F5F2]"
            :aria-expanded="mobileMenuOpen"
            aria-label="Toggle navigation menu"
            @click="mobileMenuOpen = !mobileMenuOpen"
          >
            <Icon :name="mobileMenuOpen ? 'x' : 'menu'" size="sm" />
          </button>
        </div>
      </nav>

      <!-- Mobile Dropdown Navigation -->
      <div
        v-if="mobileMenuOpen"
        class="border-t border-[#E7E5E0] bg-[#F9F8F6] px-4 py-3 md:hidden dark:border-[#26292E] dark:bg-[#0E0F11]"
      >
        <div class="flex flex-col gap-1">
          <router-link
            v-if="showModelPlazaEntry"
            to="/model-plaza"
            class="rounded-md px-3 py-2 text-sm font-medium text-[#1D1D1D] hover:bg-[#F2F0EC] dark:text-[#F5F5F2] dark:hover:bg-[#1B1E23]"
            @click="mobileMenuOpen = false"
          >
            {{ t('nav.modelPlaza') }}
          </router-link>
          <router-link
            v-if="showPublicTransitEntry"
            to="/public/transit"
            class="rounded-md px-3 py-2 text-sm font-medium text-[#1D1D1D] hover:bg-[#F2F0EC] dark:text-[#F5F5F2] dark:hover:bg-[#1B1E23]"
            @click="mobileMenuOpen = false"
          >
            {{ t('publicTransit.nav') }}
          </router-link>
          <router-link
            to="/key-usage"
            class="rounded-md px-3 py-2 text-sm font-medium text-[#1D1D1D] hover:bg-[#F2F0EC] dark:text-[#F5F5F2] dark:hover:bg-[#1B1E23]"
            @click="mobileMenuOpen = false"
          >
            {{ t('home.enterprise.keyUsageNav') }}
          </router-link>
          <a
            v-if="docUrl"
            :href="docUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex items-center justify-between rounded-md px-3 py-2 text-sm font-medium text-[#1D1D1D] hover:bg-[#F2F0EC] dark:text-[#F5F5F2] dark:hover:bg-[#1B1E23]"
            @click="mobileMenuOpen = false"
          >
            <span>{{ t('home.docs') }}</span>
            <Icon name="externalLink" size="xs" />
          </a>
        </div>
      </div>
    </header>

    <main class="flex-1">
      <!-- Asymmetric 12-Col Hero -->
      <section
        class="drafting-grid relative border-b border-[#E7E5E0] dark:border-[#26292E]"
      >
        <div
          class="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 py-14 sm:px-6 sm:py-16 lg:grid-cols-12 lg:gap-12 lg:px-8 lg:py-20"
        >
          <!-- Left: Brand Value Proposition -->
          <div class="min-w-0 lg:col-span-5">
            <div class="mb-5 inline-flex items-center gap-2">
              <svg class="h-2.5 w-2.5 shrink-0" viewBox="0 0 12 12" aria-hidden="true">
                <polygon points="6,0 12,6 6,12 0,6" class="fill-[#E86F2D] dark:fill-[#F07C3D]" />
              </svg>
              <span
                class="font-mono text-xs font-semibold uppercase tracking-[0.08em] text-[#C24E12] dark:text-[#F07C3D]"
              >
                {{ t('home.enterprise.eyebrow') }}
              </span>
            </div>

            <h1
              class="text-4xl font-bold leading-[1.06] tracking-[-0.025em] text-[#1D1D1D] sm:text-5xl lg:text-[3.5rem] dark:text-[#F5F5F2]"
            >
              {{ siteName }}
            </h1>

            <p
              class="mt-4 text-lg font-medium leading-snug tracking-[-0.01em] text-[#1D1D1D]/90 sm:text-xl dark:text-[#F5F5F2]/90"
            >
              {{ siteSubtitle }}
            </p>

            <p
              class="mt-4 max-w-lg text-[15px] leading-relaxed text-[#57534E] dark:text-[#A1A1AA]"
            >
              {{ t('home.enterprise.heroLead') }}
            </p>

            <!-- Dual CTAs -->
            <div class="mt-8 flex flex-wrap items-center gap-3">
              <router-link
                :to="isAuthenticated ? dashboardPath : '/login'"
                class="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-[#E86F2D] px-6 text-sm font-medium text-white transition-colors hover:bg-[#CF5A1C]"
              >
                <span>{{ isAuthenticated ? t('home.goToDashboard') : t('home.getStarted') }}</span>
                <Icon name="arrowRight" size="sm" :stroke-width="2" />
              </router-link>

              <router-link
                :to="secondaryCtaTo"
                class="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-[#D6D3CD] bg-white px-5 text-sm font-medium text-[#1D1D1D] transition-colors hover:border-[#1D1D1D] dark:border-[#2E3238] dark:bg-[#15171A] dark:text-[#F5F5F2] dark:hover:border-[#52525B]"
              >
                <span>{{ secondaryCtaLabel }}</span>
              </router-link>
            </div>

            <!-- 3 Factual Architecture Tags -->
            <div
              class="mt-9 flex flex-wrap items-center gap-x-6 gap-y-2.5 border-t border-[#E7E5E0] pt-5 dark:border-[#26292E]"
            >
              <div
                v-for="tag in architectureTags"
                :key="tag.key"
                class="inline-flex items-center gap-2 text-xs font-medium text-[#57534E] dark:text-[#A1A1AA]"
              >
                <Icon
                  :name="tag.icon"
                  size="sm"
                  class="text-[#C24E12] dark:text-[#F07C3D]"
                />
                <span>{{ t(tag.key) }}</span>
              </div>
            </div>
          </div>

          <!-- Right: Interactive API Workbench (retains .terminal-container) -->
          <div class="min-w-0 lg:col-span-7">
            <div class="terminal-container w-full min-w-0">
              <EnterpriseApiWorkbench :site-name="siteName" />
            </div>
          </div>
        </div>
      </section>

      <!-- Numbered Core Capabilities Grid (01–04) -->
      <section class="border-b border-[#E7E5E0] dark:border-[#26292E]">
        <div class="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <div class="mb-10 max-w-2xl">
            <div class="mb-3 flex items-center gap-2.5">
              <span class="h-px w-6 bg-[#E86F2D] dark:bg-[#F07C3D]" />
              <span
                class="font-mono text-xs font-semibold uppercase tracking-[0.08em] text-[#C24E12] dark:text-[#F07C3D]"
              >
                {{ t('home.enterprise.capabilities.sectionLabel') }}
              </span>
            </div>
            <h2
              class="text-2xl font-bold tracking-[-0.025em] text-[#1D1D1D] sm:text-3xl dark:text-[#F5F5F2]"
            >
              {{ t('home.enterprise.capabilities.title') }}
            </h2>
            <p class="mt-3 text-sm leading-relaxed text-[#57534E] sm:text-[15px] dark:text-[#A1A1AA]">
              {{ t('home.enterprise.capabilities.subtitle') }}
            </p>
          </div>

          <div
            class="grid grid-cols-1 gap-px border border-[#E7E5E0] bg-[#E7E5E0] md:grid-cols-2 dark:border-[#26292E] dark:bg-[#26292E]"
          >
            <article
              v-for="item in capabilityItems"
              :key="item.key"
              class="flex flex-col justify-between bg-white p-6 transition-colors hover:bg-[#FAF9F7] sm:p-8 dark:bg-[#15171A] dark:hover:bg-[#191C20]"
            >
              <div class="mb-6 flex items-center justify-between gap-4">
                <span
                  class="font-mono text-xs font-semibold tracking-[0.12em] text-[#C24E12] tabular-nums dark:text-[#F07C3D]"
                >
                  {{ t(`home.enterprise.capabilities.items.${item.key}.index`) }}
                </span>
                <div
                  class="flex h-9 w-9 items-center justify-center rounded border border-[#E7E5E0] bg-[#F9F8F6] text-[#1D1D1D] dark:border-[#26292E] dark:bg-[#1B1E23] dark:text-[#F5F5F2]"
                >
                  <Icon :name="item.icon" size="sm" />
                </div>
              </div>
              <div>
                <h3
                  class="text-lg font-semibold tracking-[-0.015em] text-[#1D1D1D] dark:text-[#F5F5F2]"
                >
                  {{ t(`home.enterprise.capabilities.items.${item.key}.title`) }}
                </h3>
                <p class="mt-2.5 text-sm leading-relaxed text-[#57534E] dark:text-[#A1A1AA]">
                  {{ t(`home.enterprise.capabilities.items.${item.key}.desc`) }}
                </p>
              </div>
            </article>
          </div>
        </div>
      </section>

      <!-- Model Ecosystem Section (Dual-Track, Fully Uncollapsed) -->
      <section class="border-b border-[#E7E5E0] dark:border-[#26292E]">
        <div class="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <div class="mb-10 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
            <div class="max-w-2xl">
              <div class="mb-3 flex items-center gap-2.5">
                <span class="h-px w-6 bg-[#E86F2D] dark:bg-[#F07C3D]" />
                <span
                  class="font-mono text-xs font-semibold uppercase tracking-[0.08em] text-[#C24E12] dark:text-[#F07C3D]"
                >
                  {{ t('home.enterprise.ecosystem.sectionLabel') }}
                </span>
              </div>
              <h2
                class="text-2xl font-bold tracking-[-0.025em] text-[#1D1D1D] sm:text-3xl dark:text-[#F5F5F2]"
              >
                {{ t('home.enterprise.ecosystem.title') }}
              </h2>
              <p class="mt-2.5 text-sm leading-relaxed text-[#57534E] sm:text-[15px] dark:text-[#A1A1AA]">
                {{ t('home.enterprise.ecosystem.subtitle') }}
              </p>
            </div>

            <router-link
              v-if="showModelPlazaEntry"
              to="/model-plaza"
              class="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-[#D6D3CD] bg-white px-4 text-sm font-medium text-[#1D1D1D] transition-colors hover:border-[#1D1D1D] dark:border-[#2E3238] dark:bg-[#15171A] dark:text-[#F5F5F2] dark:hover:border-[#52525B]"
            >
              <span>{{ t('home.enterprise.ecosystem.openPlaza') }}</span>
              <Icon name="arrowRight" size="xs" />
            </router-link>
          </div>

          <!-- Track 1: All 8 Domestic Models (always expanded, never collapsed) -->
          <div data-testid="ecosystem-domestic">
            <div class="mb-3 flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
              <div class="flex flex-wrap items-center gap-2.5">
                <svg class="h-2.5 w-2.5 shrink-0" viewBox="0 0 12 12" aria-hidden="true">
                  <polygon points="6,0 12,6 6,12 0,6" class="fill-[#E86F2D] dark:fill-[#F07C3D]" />
                </svg>
                <h3 class="text-base font-semibold tracking-[-0.015em] text-[#1D1D1D] dark:text-[#F5F5F2]">
                  {{ t('home.enterprise.ecosystem.domesticTitle') }}
                </h3>
                <span
                  class="rounded-sm border border-[#E86F2D]/30 bg-[#E86F2D]/10 px-2 py-0.5 font-mono text-[10px] font-semibold tracking-[0.06em] text-[#C24E12] dark:border-[#F07C3D]/35 dark:bg-[#F07C3D]/15 dark:text-[#F07C3D]"
                >
                  {{ t('home.enterprise.ecosystem.domesticBadge') }}
                </span>
              </div>
              <p class="text-xs text-[#57534E] dark:text-[#A1A1AA]">
                {{ t('home.enterprise.ecosystem.domesticDesc') }}
              </p>
            </div>

            <div
              class="grid grid-cols-2 gap-px border border-[#E7E5E0] bg-[#E7E5E0] lg:grid-cols-4 dark:border-[#26292E] dark:bg-[#26292E]"
            >
              <div
                v-for="provider in domesticProviders"
                :key="provider.id"
                :data-testid="`provider-card-${provider.id}`"
                class="flex flex-col justify-between gap-4 bg-white p-4 transition-colors hover:bg-[#FAF9F7] sm:p-5 dark:bg-[#15171A] dark:hover:bg-[#191C20]"
              >
                <div class="flex items-center justify-between gap-2">
                  <div
                    class="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#E7E5E0] bg-[#F9F8F6] dark:border-[#26292E] dark:bg-[#1B1E23]"
                    :class="provider.iconClass"
                  >
                    <PlatformIcon :platform="provider.platform" size="lg" />
                  </div>
                  <span
                    class="inline-flex shrink-0 items-center gap-1.5 font-mono text-[10px] font-medium text-[#C24E12] dark:text-[#F07C3D]"
                  >
                    <span class="h-1.5 w-1.5 rounded-full bg-[#E86F2D] dark:bg-[#F07C3D]" />
                    {{ t('home.providers.supported') }}
                  </span>
                </div>

                <div class="min-w-0">
                  <div class="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span class="text-sm font-semibold tracking-[-0.015em] text-[#1D1D1D] sm:text-[15px] dark:text-[#F5F5F2]">
                      {{ t(`home.enterprise.ecosystem.providers.${provider.id}.name`) }}
                    </span>
                    <span class="text-[11px] text-[#57534E] dark:text-[#A1A1AA]">
                      {{ t(`home.enterprise.ecosystem.providers.${provider.id}.vendor`) }}
                    </span>
                  </div>
                  <p class="mt-1.5 text-xs leading-relaxed text-[#57534E] dark:text-[#A1A1AA]">
                    {{ t(`home.enterprise.ecosystem.providers.${provider.id}.desc`) }}
                  </p>
                  <div class="mt-2 font-mono text-[10px] text-[#78716C] dark:text-[#71717A]">
                    {{ provider.protocol }}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- Track 2: Global Frontier Models (5 providers, always expanded) -->
          <div data-testid="ecosystem-global" class="mt-8">
            <div class="mb-3 flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
              <div class="flex flex-wrap items-center gap-2.5">
                <span class="h-2 w-2 shrink-0 bg-[#1D1D1D] dark:bg-[#F5F5F2]" aria-hidden="true" />
                <h3 class="text-base font-semibold tracking-[-0.015em] text-[#1D1D1D] dark:text-[#F5F5F2]">
                  {{ t('home.enterprise.ecosystem.globalTitle') }}
                </h3>
                <span
                  class="rounded-sm border border-[#D6D3CD] bg-[#F2F0EC] px-2 py-0.5 font-mono text-[10px] font-semibold tracking-[0.06em] text-[#57534E] dark:border-[#2E3238] dark:bg-[#1B1E23] dark:text-[#A1A1AA]"
                >
                  {{ t('home.enterprise.ecosystem.globalBadge') }}
                </span>
              </div>
              <p class="text-xs text-[#57534E] dark:text-[#A1A1AA]">
                {{ t('home.enterprise.ecosystem.globalDesc') }}
              </p>
            </div>

            <div
              class="grid grid-cols-2 gap-px border border-[#E7E5E0] bg-[#E7E5E0] sm:grid-cols-3 lg:grid-cols-5 dark:border-[#26292E] dark:bg-[#26292E]"
            >
              <div
                v-for="(provider, idx) in globalProviders"
                :key="provider.id"
                :data-testid="`provider-card-${provider.id}`"
                class="flex flex-col justify-between gap-4 bg-white p-4 transition-colors hover:bg-[#FAF9F7] sm:p-5 dark:bg-[#15171A] dark:hover:bg-[#191C20]"
                :class="idx === globalProviders.length - 1 ? 'col-span-2 sm:col-span-1' : ''"
              >
                <div class="flex items-center justify-between gap-2">
                  <div
                    class="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#E7E5E0] bg-[#F9F8F6] dark:border-[#26292E] dark:bg-[#1B1E23]"
                    :class="provider.iconClass"
                  >
                    <PlatformIcon :platform="provider.platform" size="lg" />
                  </div>
                  <span
                    class="inline-flex shrink-0 items-center gap-1.5 font-mono text-[10px] font-medium text-[#C24E12] dark:text-[#F07C3D]"
                  >
                    <span class="h-1.5 w-1.5 rounded-full bg-[#E86F2D] dark:bg-[#F07C3D]" />
                    {{ t('home.providers.supported') }}
                  </span>
                </div>

                <div class="min-w-0">
                  <div class="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span class="text-sm font-semibold tracking-[-0.015em] text-[#1D1D1D] sm:text-[15px] dark:text-[#F5F5F2]">
                      {{ t(`home.enterprise.ecosystem.providers.${provider.id}.name`) }}
                    </span>
                    <span class="text-[11px] text-[#57534E] dark:text-[#A1A1AA]">
                      {{ t(`home.enterprise.ecosystem.providers.${provider.id}.vendor`) }}
                    </span>
                  </div>
                  <p class="mt-1.5 text-xs leading-relaxed text-[#57534E] dark:text-[#A1A1AA]">
                    {{ t(`home.enterprise.ecosystem.providers.${provider.id}.desc`) }}
                  </p>
                  <div class="mt-2 font-mono text-[10px] text-[#78716C] dark:text-[#71717A]">
                    {{ provider.protocol }}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- Extensibility Strip -->
          <div
            class="mt-4 flex flex-col items-start justify-between gap-3 border border-[#E7E5E0] bg-[#F2F0EC] px-4 py-3 sm:flex-row sm:items-center sm:px-5 dark:border-[#26292E] dark:bg-[#15171A]"
          >
            <div class="flex min-w-0 flex-wrap items-center gap-2.5 text-xs text-[#57534E] dark:text-[#A1A1AA]">
              <span
                class="shrink-0 rounded-sm border border-[#D6D3CD] bg-white px-2 py-0.5 font-mono text-[10px] font-semibold tracking-[0.06em] text-[#1D1D1D] dark:border-[#2E3238] dark:bg-[#1B1E23] dark:text-[#F5F5F2]"
              >
                {{ t('home.enterprise.ecosystem.moreStripLabel') }}
              </span>
              <span class="leading-relaxed">
                {{ t('home.enterprise.ecosystem.moreStripText') }}
              </span>
            </div>
            <router-link
              v-if="showModelPlazaEntry"
              to="/model-plaza"
              class="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[#C24E12] transition-colors hover:text-[#1D1D1D] dark:text-[#F07C3D] dark:hover:text-[#F5F5F2]"
            >
              <span>{{ t('home.enterprise.ecosystem.openPlaza') }}</span>
              <Icon name="arrowRight" size="xs" />
            </router-link>
          </div>
        </div>
      </section>

      <!-- Enterprise Comparison Table -->
      <section class="border-b border-[#E7E5E0] dark:border-[#26292E]">
        <div class="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <div class="mb-10 max-w-2xl">
            <h2
              class="text-2xl font-bold tracking-[-0.025em] text-[#1D1D1D] sm:text-3xl dark:text-[#F5F5F2]"
            >
              {{ t('home.comparison.title') }}
            </h2>
          </div>

          <!-- Mobile Stacked Comparison (no hidden horizontal column) -->
          <div
            class="divide-y divide-[#E7E5E0] border border-[#E7E5E0] bg-white sm:hidden dark:divide-[#26292E] dark:border-[#26292E] dark:bg-[#15171A]"
          >
            <div v-for="rowKey in comparisonRows" :key="`mobile-${rowKey}`" class="p-4">
              <div class="mb-3 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[#57534E] dark:text-[#A1A1AA]">
                {{ t(`home.comparison.items.${rowKey}.feature`) }}
              </div>
              <div class="grid grid-cols-1 gap-2">
                <div class="flex items-start justify-between gap-3 rounded-sm border border-[#E7E5E0] px-3 py-2.5 dark:border-[#26292E]">
                  <span class="shrink-0 text-xs text-[#57534E] dark:text-[#A1A1AA]">
                    {{ t('home.comparison.headers.official') }}
                  </span>
                  <span class="text-right text-xs text-[#57534E] dark:text-[#A1A1AA]">
                    {{ t(`home.comparison.items.${rowKey}.official`) }}
                  </span>
                </div>
                <div class="flex items-start justify-between gap-3 rounded-sm border border-[#E86F2D]/25 bg-[#F9F8F6] px-3 py-2.5 dark:border-[#F07C3D]/30 dark:bg-[#1B1E23]">
                  <span class="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-[#1D1D1D] dark:text-[#F5F5F2]">
                    <svg class="h-2 w-2 shrink-0" viewBox="0 0 12 12" aria-hidden="true">
                      <polygon points="6,0 12,6 6,12 0,6" class="fill-[#E86F2D] dark:fill-[#F07C3D]" />
                    </svg>
                    <span>{{ siteName }}</span>
                  </span>
                  <span class="inline-flex items-center justify-end gap-1.5 text-right text-xs font-medium text-[#1D1D1D] dark:text-[#F5F5F2]">
                    <Icon
                      name="check"
                      size="xs"
                      class="shrink-0 text-[#C24E12] dark:text-[#F07C3D]"
                      :stroke-width="2.2"
                    />
                    <span>{{ t(`home.comparison.items.${rowKey}.us`) }}</span>
                  </span>
                </div>
              </div>
            </div>
          </div>

          <!-- Desktop Comparison Table -->
          <div
            class="hidden overflow-x-auto border border-[#E7E5E0] bg-white sm:block dark:border-[#26292E] dark:bg-[#15171A]"
          >
            <table class="w-full min-w-[560px] border-collapse text-left">
              <thead>
                <tr class="border-b border-[#E7E5E0] dark:border-[#26292E]">
                  <th
                    class="w-[24%] px-5 py-4 font-mono text-xs font-semibold uppercase tracking-[0.06em] text-[#57534E] sm:px-6 dark:text-[#A1A1AA]"
                  >
                    {{ t('home.comparison.headers.feature') }}
                  </th>
                  <th
                    class="w-[38%] px-5 py-4 text-sm font-semibold text-[#57534E] sm:px-6 dark:text-[#A1A1AA]"
                  >
                    {{ t('home.comparison.headers.official') }}
                  </th>
                  <th
                    class="w-[38%] border-l border-[#E7E5E0] bg-[#F2F0EC] px-5 py-4 text-sm font-semibold text-[#1D1D1D] sm:px-6 dark:border-[#26292E] dark:bg-[#1B1E23] dark:text-[#F5F5F2]"
                  >
                    <span class="inline-flex items-center gap-2">
                      <svg class="h-2.5 w-2.5 shrink-0" viewBox="0 0 12 12" aria-hidden="true">
                        <polygon points="6,0 12,6 6,12 0,6" class="fill-[#E86F2D] dark:fill-[#F07C3D]" />
                      </svg>
                      <span>{{ siteName }}</span>
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="(rowKey, idx) in comparisonRows"
                  :key="rowKey"
                  :class="
                    idx < comparisonRows.length - 1
                      ? 'border-b border-[#E7E5E0] dark:border-[#26292E]'
                      : ''
                  "
                >
                  <td
                    class="px-5 py-4 text-sm font-medium text-[#1D1D1D] sm:px-6 dark:text-[#F5F5F2]"
                  >
                    {{ t(`home.comparison.items.${rowKey}.feature`) }}
                  </td>
                  <td
                    class="px-5 py-4 text-sm text-[#57534E] sm:px-6 dark:text-[#A1A1AA]"
                  >
                    {{ t(`home.comparison.items.${rowKey}.official`) }}
                  </td>
                  <td
                    class="border-l border-[#E7E5E0] bg-[#F9F8F6] px-5 py-4 text-sm font-medium text-[#1D1D1D] sm:px-6 dark:border-[#26292E] dark:bg-[#181B20] dark:text-[#F5F5F2]"
                  >
                    <span class="inline-flex items-center gap-2">
                      <Icon
                        name="check"
                        size="xs"
                        class="shrink-0 text-[#C24E12] dark:text-[#F07C3D]"
                        :stroke-width="2.2"
                      />
                      <span>{{ t(`home.comparison.items.${rowKey}.us`) }}</span>
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- Closing Enterprise CTA Band -->
      <section class="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <div
          class="relative overflow-hidden rounded-lg border border-[#26292E] bg-[#18191C] px-6 py-12 text-[#F5F5F2] sm:px-10 sm:py-14 lg:px-14"
        >
          <!-- Subtle geometric apex diamond motif -->
          <svg
            class="pointer-events-none absolute -right-12 top-1/2 hidden h-72 w-72 -translate-y-1/2 opacity-90 sm:block"
            viewBox="0 0 288 288"
            aria-hidden="true"
          >
            <polygon
              fill="#E86F2D"
              fill-opacity="0.9"
              points="144,36 176,88 144,140 112,88"
            />
            <polygon
              fill="none"
              stroke="#FFFFFF"
              stroke-opacity="0.1"
              stroke-width="1.5"
              points="111.5,93.65 141.47,141.83 122.42,172.45 111.5,154.89 54.6,246.35 16.5,246.35"
            />
            <polygon
              fill="none"
              stroke="#FFFFFF"
              stroke-opacity="0.1"
              stroke-width="1.5"
              points="176.5,93.65 271.5,246.35 233.4,246.35 176.5,154.89 119.6,246.35 81.5,246.35"
            />
          </svg>

          <div class="relative z-10 max-w-xl">
            <h2 class="text-2xl font-bold tracking-[-0.025em] text-[#F5F5F2] sm:text-3xl">
              {{ t('home.enterprise.cta.title') }}
            </h2>
            <p class="mt-3 text-sm leading-relaxed text-[#A1A1AA] sm:text-[15px]">
              {{ t('home.enterprise.cta.description') }}
            </p>
            <div class="mt-7 flex flex-wrap items-center gap-3">
              <router-link
                :to="closingPrimaryCtaTo"
                class="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-[#E86F2D] px-5 text-sm font-medium text-white transition-colors hover:bg-[#CF5A1C]"
              >
                <span>{{
                  isAuthenticated ? t('home.goToDashboard') : t('home.enterprise.cta.primary')
                }}</span>
                <Icon name="arrowRight" size="sm" :stroke-width="2" />
              </router-link>
              <router-link
                to="/key-usage"
                class="inline-flex h-10 items-center justify-center rounded-md border border-[#3F434A] bg-transparent px-5 text-sm font-medium text-[#F5F5F2] transition-colors hover:border-[#F5F5F2]"
              >
                {{ t('home.enterprise.cta.secondary') }}
              </router-link>
            </div>
          </div>
        </div>
      </section>
    </main>

    <!-- Enterprise Footer -->
    <footer class="border-t border-[#E7E5E0] dark:border-[#26292E]">
      <div
        class="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8"
      >
        <div class="flex min-w-0 flex-col gap-1.5">
          <div class="flex items-center gap-2.5">
            <BrandLogo :src="siteLogo" :alt="siteName" size-class="h-6 w-6" />
            <span class="text-sm font-semibold tracking-[-0.015em] text-[#1D1D1D] dark:text-[#F5F5F2]">
              {{ siteName }}
            </span>
          </div>
          <p class="text-xs text-[#57534E] dark:text-[#A1A1AA]">
            {{ t('home.enterprise.footer.tagline') }}
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#57534E] dark:text-[#A1A1AA]">
          <router-link
            v-if="showModelPlazaEntry"
            to="/model-plaza"
            class="transition-colors hover:text-[#1D1D1D] dark:hover:text-[#F5F5F2]"
          >
            {{ t('nav.modelPlaza') }}
          </router-link>
          <router-link
            v-if="showPublicTransitEntry"
            to="/public/transit"
            class="transition-colors hover:text-[#1D1D1D] dark:hover:text-[#F5F5F2]"
          >
            {{ t('publicTransit.nav') }}
          </router-link>
          <router-link
            to="/key-usage"
            class="transition-colors hover:text-[#1D1D1D] dark:hover:text-[#F5F5F2]"
          >
            {{ t('home.enterprise.keyUsageNav') }}
          </router-link>
          <a
            v-if="docUrl"
            :href="docUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="transition-colors hover:text-[#1D1D1D] dark:hover:text-[#F5F5F2]"
          >
            {{ t('home.docs') }}
          </a>
          <span class="tabular-nums">
            &copy; {{ currentYear }} {{ siteName }}
          </span>
        </div>
      </div>
    </footer>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAuthStore, useAppStore } from '@/stores'
import BrandLogo from '@/components/common/BrandLogo.vue'
import LocaleSwitcher from '@/components/common/LocaleSwitcher.vue'
import EnterpriseApiWorkbench from '@/components/landing/EnterpriseApiWorkbench.vue'
import Icon from '@/components/icons/Icon.vue'
import PlatformIcon from '@/components/common/PlatformIcon.vue'
import type { GroupPlatform } from '@/types'
import { sanitizeUrl } from '@/utils/url'
import { FeatureFlags, isFeatureFlagEnabled } from '@/utils/featureFlags'

const { t } = useI18n()

const authStore = useAuthStore()
const appStore = useAppStore()

// Site settings - directly from appStore (already initialized from injected config)
const siteName = computed(
  () => appStore.cachedPublicSettings?.site_name || appStore.siteName || '三人行',
)
const siteLogo = computed(() =>
  sanitizeUrl(appStore.cachedPublicSettings?.site_logo || appStore.siteLogo || '', {
    allowRelative: true,
    allowDataUrl: true,
  }),
)
const siteSubtitle = computed(
  () => appStore.cachedPublicSettings?.site_subtitle || t('home.enterprise.heroSubtitleFallback'),
)
const docUrl = computed(() =>
  sanitizeUrl(appStore.cachedPublicSettings?.doc_url || appStore.docUrl || ''),
)
const homeContent = computed(() => appStore.cachedPublicSettings?.home_content || '')
const hasHomeContent = computed(() => homeContent.value.trim().length > 0)
const compactHomeEnabled = computed(
  () => appStore.cachedPublicSettings?.compact_home_enabled === true,
)
const modelPlazaEnabled = computed(() => isFeatureFlagEnabled(FeatureFlags.modelPlaza))
const registrationEnabled = computed(
  () => appStore.cachedPublicSettings?.registration_enabled !== false,
)

// Check if homeContent is a URL (for iframe display)
const isHomeContentUrl = computed(() => {
  const content = homeContent.value.trim()
  return content.startsWith('http://') || content.startsWith('https://')
})

// UI state
const isDark = ref(document.documentElement.classList.contains('dark'))
const mobileMenuOpen = ref(false)

// Auth state
const isAuthenticated = computed(() => authStore.isAuthenticated)
const modelPlazaRequiresAuth = computed(
  () => appStore.cachedPublicSettings?.model_plaza_require_auth === true,
)
const showModelPlazaEntry = computed(
  () => modelPlazaEnabled.value && (isAuthenticated.value || !modelPlazaRequiresAuth.value),
)
const showPublicTransitEntry = computed(
  () => appStore.cachedPublicSettings?.public_transit_page_enabled === true,
)
const isAdmin = computed(() => authStore.isAdmin)
const dashboardPath = computed(() => (isAdmin.value ? '/admin/dashboard' : '/dashboard'))
const userInitial = computed(() => {
  const user = authStore.user
  if (!user || !user.email) return ''
  return user.email.charAt(0).toUpperCase()
})

const secondaryCtaTo = computed(() => (showModelPlazaEntry.value ? '/model-plaza' : '/key-usage'))
const secondaryCtaLabel = computed(() =>
  showModelPlazaEntry.value
    ? t('home.enterprise.ecosystem.openPlaza')
    : t('home.enterprise.cta.secondary'),
)
const closingPrimaryCtaTo = computed(() => {
  if (isAuthenticated.value) return dashboardPath.value
  return registrationEnabled.value ? '/register' : '/login'
})

const architectureTags = [
  { key: 'home.tags.subscriptionToApi', icon: 'swap' as const },
  { key: 'home.tags.stickySession', icon: 'shield' as const },
  { key: 'home.tags.realtimeBilling', icon: 'chart' as const },
]

const capabilityItems = [
  { key: 'unifiedGateway', icon: 'server' as const },
  { key: 'haRouting', icon: 'sync' as const },
  { key: 'sessionGovernance', icon: 'shield' as const },
  { key: 'billingAudit', icon: 'chart' as const },
]

interface EcosystemProvider {
  id:
    | 'deepseek'
    | 'qwen'
    | 'kimi'
    | 'zhipu'
    | 'minimax'
    | 'doubao'
    | 'hunyuan'
    | 'mimo'
    | 'claude'
    | 'gpt'
    | 'gemini'
    | 'grok'
    | 'antigravity'
  platform: GroupPlatform
  iconClass: string
  protocol: string
}

const domesticProviders: EcosystemProvider[] = [
  { id: 'deepseek', platform: 'deepseek', iconClass: 'text-[#4D6BFE] dark:text-[#758EFF]', protocol: '/v1/chat/completions' },
  { id: 'qwen', platform: 'qwen', iconClass: 'text-[#615CED] dark:text-[#8E8AF6]', protocol: '/v1/chat/completions' },
  { id: 'kimi', platform: 'kimi', iconClass: 'text-[#1D1D1D] dark:text-[#F5F5F2]', protocol: '/v1/chat/completions' },
  { id: 'zhipu', platform: 'zhipu', iconClass: 'text-[#3859FF] dark:text-[#6E86FF]', protocol: '/v1/chat/completions' },
  { id: 'minimax', platform: 'minimax', iconClass: 'text-[#E8506B] dark:text-[#F4748B]', protocol: '/v1/chat/completions' },
  { id: 'doubao', platform: 'doubao', iconClass: 'text-[#3370FF] dark:text-[#6895FF]', protocol: '/v1/chat/completions' },
  { id: 'hunyuan', platform: 'hunyuan', iconClass: 'text-[#006EFF] dark:text-[#4D9BFF]', protocol: '/v1/chat/completions' },
  { id: 'mimo', platform: 'mimo', iconClass: 'text-[#FF6900] dark:text-[#FF8533]', protocol: '/v1/chat/completions' },
]

const globalProviders: EcosystemProvider[] = [
  { id: 'claude', platform: 'anthropic', iconClass: 'text-[#D97757] dark:text-[#E59277]', protocol: '/v1/messages' },
  { id: 'gpt', platform: 'openai', iconClass: 'text-[#1D1D1D] dark:text-[#F5F5F2]', protocol: '/v1/responses' },
  { id: 'gemini', platform: 'gemini', iconClass: 'text-[#4285F4] dark:text-[#73A7FF]', protocol: '/v1beta/models' },
  { id: 'grok', platform: 'grok', iconClass: 'text-[#1D1D1D] dark:text-[#F5F5F2]', protocol: '/v1/chat/completions' },
  { id: 'antigravity', platform: 'antigravity', iconClass: 'text-[#E86F2D] dark:text-[#F07C3D]', protocol: 'Unified Pool' },
]

const comparisonRows = ['pricing', 'models', 'management', 'stability', 'control'] as const

// Current year for footer
const currentYear = computed(() => new Date().getFullYear())

// Toggle theme
function toggleTheme() {
  isDark.value = !isDark.value
  document.documentElement.classList.toggle('dark', isDark.value)
  localStorage.setItem('theme', isDark.value ? 'dark' : 'light')
}

// Initialize theme
function initTheme() {
  const savedTheme = localStorage.getItem('theme')
  if (
    savedTheme === 'dark' ||
    (!savedTheme && window.matchMedia('(prefers-color-scheme: dark)').matches)
  ) {
    isDark.value = true
    document.documentElement.classList.add('dark')
  }
}

onMounted(() => {
  initTheme()

  // Check auth state
  authStore.checkAuth()

  // Ensure public settings are loaded (will use cache if already loaded from injected config)
  if (!appStore.publicSettingsLoaded) {
    appStore.fetchPublicSettings()
  }
})
</script>

<style scoped>
.landing-font {
  font-family:
    -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei',
    'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
}

.drafting-grid {
  background-image:
    linear-gradient(to right, rgba(29, 29, 29, 0.04) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(29, 29, 29, 0.04) 1px, transparent 1px);
  background-size: 48px 48px;
}

:global(.dark) .drafting-grid {
  background-image:
    linear-gradient(to right, rgba(245, 245, 242, 0.04) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(245, 245, 242, 0.04) 1px, transparent 1px);
}

.terminal-container {
  position: relative;
  display: block;
  width: 100%;
  max-width: 100%;
  min-width: 0;
}
</style>
