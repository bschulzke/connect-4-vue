<template>
  <section :class="['player-panel', `player-panel-${player}`, { active }]" :aria-labelledby="`player-${player}-name`">
    <div class="player-head">
      <span v-if="colorOptions" :class="[`piece-${player}`, 'player-tile']" aria-hidden="true"></span>
      <button v-else type="button" :class="[`p${player}-circle`, `piece-${player}`, 'player-tile']"
        :aria-label="`Change ${name}'s colour`" @click="emit('pickColor', $event.currentTarget as HTMLElement)"/>
      <div class="player-titles">
        <h2 :id="`player-${player}-name`" class="player-name">{{ name }}</h2>
        <p class="player-state">{{ stateText }}</p>
      </div>
    </div>
    <div class="segmented player-type" role="radiogroup" :aria-label="name">
      <label v-for="option in OPTIONS" :key="option" :class="['segment', { on: type === option, disabled: optionsDisabled }]">
        <input type="radio" :name="`player-${player}-type`" :value="option" :checked="type === option"
          :disabled="optionsDisabled" @change="emit('update:type', option)">
        <span>{{ option }}</span>
      </label>
    </div>
    <DifficultySlider v-if="type === 'AI'" :player="player" :optionsDisabled="optionsDisabled"
      :modelValue="level" @update:modelValue="(value) => emit('update:level', value)"/>
    <ColorSwatches v-if="colorOptions && color" :player="player" :options="colorOptions" :modelValue="color"
      @update:modelValue="(value) => emit('update:color', value)"/>
  </section>
</template>

<script lang="ts">
export type PlayerOption = 'Human' | 'AI';
const OPTIONS: PlayerOption[] = ['Human', 'AI'];
</script>

<script setup lang="ts">
import { computed } from 'vue';
import DifficultySlider from './DifficultySlider.vue';
import ColorSwatches from './ColorSwatches.vue';
import type { Level } from '../ai/alphaBeta.ts';
import { playerName } from '../game/players.ts';

const props = defineProps<{
  player: 1 | 2;
  type: PlayerOption;
  level: Level;
  optionsDisabled: boolean;
  /** This player is to move. */
  active: boolean;
  thinking: boolean;
  /** Show the colours inline (in the settings sheet) instead of a button that opens the colour picker. */
  colorOptions?: string[];
  color?: string;
}>();

const emit = defineEmits<{
  'update:type': [value: PlayerOption];
  'update:level': [value: string];
  /** The tile was clicked: open this player's colour picker. Carries the tile, to return focus to. */
  pickColor: [opener: HTMLElement];
  'update:color': [color: string];
}>();

const name = computed(() => playerName(props.player));
const stateText = computed(() => {
  if (props.thinking) return 'Thinking…';
  if (props.active) return 'To move';
  return props.type === 'AI' ? 'Computer' : 'Waiting';
});
</script>
