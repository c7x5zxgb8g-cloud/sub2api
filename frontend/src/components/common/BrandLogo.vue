<script setup lang="ts">
import { computed } from 'vue'

interface Props {
  src?: string
  alt?: string
  sizeClass?: string
  showWordmark?: boolean
  brandName?: string
  subtitle?: string
}

const props = withDefaults(defineProps<Props>(), {
  src: '',
  alt: '三人行',
  sizeClass: 'h-9 w-9',
  showWordmark: false,
  brandName: '三人行',
  subtitle: ''
})

const customSrc = computed(() => props.src?.trim() ?? '')
</script>

<template>
  <span
    class="inline-flex shrink-0 items-center"
    :class="showWordmark ? 'gap-2.5' : ''"
  >
    <img
      v-if="customSrc"
      :src="customSrc"
      :alt="alt"
      :class="['shrink-0 object-contain', sizeClass]"
    />
    <svg
      v-else
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 288 288"
      role="img"
      :aria-label="alt"
      :class="['shrink-0', sizeClass]"
    >
      <polygon
        class="fill-[#E86F2D] dark:fill-[#F07C3D]"
        points="144.00,41.65 173.89,89.70 144.00,137.75 114.11,89.70"
      />
      <polygon
        class="fill-[#1D1D1D] dark:fill-[#F5F5F2]"
        points="111.50,93.65 141.47,141.83 122.42,172.45 111.50,154.89 54.60,246.35 16.50,246.35"
      />
      <polygon
        class="fill-[#1D1D1D] dark:fill-[#F5F5F2]"
        points="176.50,93.65 271.50,246.35 233.40,246.35 176.50,154.89 119.60,246.35 81.50,246.35"
      />
      <polygon
        class="fill-[#1D1D1D] dark:fill-[#F5F5F2]"
        points="165.58,180.57 206.50,246.35 168.40,246.35 146.53,211.19"
      />
    </svg>

    <span v-if="showWordmark" class="flex min-w-0 flex-col leading-tight">
      <span class="truncate text-base font-semibold tracking-tight text-[#1D1D1D] dark:text-[#F5F5F2]">
        {{ brandName }}
      </span>
      <span
        v-if="subtitle"
        class="truncate text-xs text-neutral-500 dark:text-neutral-400"
      >
        {{ subtitle }}
      </span>
    </span>
  </span>
</template>
