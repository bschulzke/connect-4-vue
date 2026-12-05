<template>
    <div class="slider-wrapper">
      <input :disabled="optionsDisabled" :value="modelValue" @input="onInput" type="range" id="al" name="a1" min="0" max="5">    
      <label disabled="true" for="a1">Difficulty</label>
    </div>
</template>

<script setup lang="ts">
import type { Level } from '../ai/alphaBeta.ts';

defineProps<{
  modelValue: Level;
  optionsDisabled: boolean;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: string];
}>();

// Emits the slider's string value ("0".."5"), as the 2023 component did.
function onInput(event: Event) {
  emit('update:modelValue', (event.target as HTMLInputElement).value);
}
</script>
