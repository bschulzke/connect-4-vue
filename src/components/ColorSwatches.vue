<template>
  <div class="swatches" role="group" :aria-label="`${name}'s colour`">
    <button v-for="color in options" :key="color" type="button"
      :class="['swatch', `piece-${player}`]" :style="{ 'background-color': color }"
      :aria-label="colorName(color)" :aria-pressed="color === modelValue"
      @click="emit('update:modelValue', color)"><span v-if="color === modelValue" class="selected-mark" aria-hidden="true">✓</span></button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { playerName } from '../game/players.ts';
import { colorName } from '../theme.ts';

const props = defineProps<{
  player: 1 | 2;
  /** The colours this player may pick (the other player's is left out). */
  options: string[];
  modelValue: string;
}>();

const emit = defineEmits<{ 'update:modelValue': [color: string] }>();

const name = computed(() => playerName(props.player));
</script>
