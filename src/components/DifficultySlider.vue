<template>
    <div class="slider-wrapper">
      <div class="slider-head">
        <label :for="inputId"><span class="visually-hidden">{{ name }}</span> Difficulty</label>
        <span class="slider-value" aria-hidden="true">{{ Number(modelValue) }} of 5</span>
      </div>
      <input :id="inputId" :disabled="optionsDisabled" :value="modelValue" @input="onInput" type="range" min="0" max="5"
        :aria-valuetext="valueText" :style="{ '--value': `${Number(modelValue) * 20}%` }">
      <div class="slider-ends" aria-hidden="true"><span>Easy</span><span>Hard</span></div>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { Level } from '../ai/alphaBeta.ts';
import { playerName } from '../game/players.ts';

const props = defineProps<{
  player: 1 | 2;
  modelValue: Level;
  optionsDisabled: boolean;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: string];
}>();

const name = computed(() => playerName(props.player));
const inputId = computed(() => `player-${props.player}-difficulty`);
const valueText = computed(() => {
  const level = Number(props.modelValue);
  const note = level === 0 ? ' (easiest)' : level === 5 ? ' (hardest)' : '';
  return `Level ${level} of 5${note}`;
});

// Emits the slider's string value ("0".."5"), as the 2023 component did.
function onInput(event: Event) {
  emit('update:modelValue', (event.target as HTMLInputElement).value);
}
</script>
