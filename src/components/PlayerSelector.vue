<template>
    <div class="dropdown-wrapper">
        <button type="button" :class="[`p${player}-circle`, `piece-${player}`, 'small-tile']"
          :aria-label="`Change ${name}'s colour`" @click="emit('pickColor', $event.currentTarget as HTMLElement)"/>
        <label :for="selectId" class="visually-hidden">{{ name }}</label>
        <select :id="selectId" :disabled="optionsDisabled" :value="modelValue" @change="onChange">
            <option>Human</option>
            <option>AI</option>
        </select>
    </div>
</template>

<script lang="ts">
export type PlayerOption = 'Human' | 'AI';
</script>

<script setup lang="ts">
import { computed } from 'vue';
import { playerName } from '../game/players.ts';

const props = defineProps<{
  player: 1 | 2;
  optionsDisabled: boolean;
  modelValue: PlayerOption;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: PlayerOption];
  /** The tile was clicked: open this player's colour picker. Carries the tile, to return focus to. */
  pickColor: [opener: HTMLElement];
}>();

const name = computed(() => playerName(props.player));
const selectId = computed(() => `player-${props.player}-type`);

function onChange(event: Event) {
  emit('update:modelValue', (event.target as HTMLSelectElement).value as PlayerOption);
}
</script>
