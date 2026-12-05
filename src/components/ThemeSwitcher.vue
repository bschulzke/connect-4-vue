<template>
  <div class="segmented theme-switcher" role="radiogroup" aria-label="Theme">
    <label v-for="theme in THEMES" :key="theme" :class="['segment', { on: modelValue === theme }]">
      <input type="radio" name="theme" :value="theme" :checked="modelValue === theme" @change="emit('update:modelValue', theme)">
      <span>{{ THEME_LABELS[theme] }}</span>
    </label>
  </div>
</template>

<script setup lang="ts">
import { THEMES, THEME_LABELS, type Theme } from '../theme.ts';

defineProps<{ modelValue: Theme }>();

const emit = defineEmits<{ 'update:modelValue': [value: Theme] }>();
</script>
