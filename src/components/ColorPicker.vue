<template>
    <div ref="dialog" @click.prevent.stop @keydown="onKeydown" class="color-picker"
      role="dialog" aria-modal="true" :aria-label="`${name}'s colour`">
        <button type="button" class="close-button" aria-label="Close" @click="emit('close')">
          <font-awesome-icon icon="fa-solid fa-x"/>
        </button>
        <button
        v-for="color in colorOptions"
        v-bind:key="color"
        type="button"
        :class="['big-tile', `piece-${player}`, {chosen: color == playerColor}]"
        :style="{ 'background-color': color }"
        :aria-label="colorName(color)"
        :aria-pressed="color == playerColor"
        @click="emit('color', color)"
        ><span v-if="color == playerColor" class="selected-mark" aria-hidden="true">✓</span></button>
    </div>
</template>

<script setup lang="ts">
import { computed, onMounted, useTemplateRef } from 'vue';
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome';
import { playerName } from '../game/players.ts';
import { colorName } from '../theme.ts';

const props = defineProps<{
  player: 1 | 2;
  colorOptions: string[];
  playerColor: string;
}>();

const emit = defineEmits<{
  close: [];
  color: [color: string];
}>();

const name = computed(() => playerName(props.player));
const dialog = useTemplateRef<HTMLElement>('dialog');

function buttons(): HTMLButtonElement[] {
  return Array.from(dialog.value?.querySelectorAll('button') ?? []);
}

onMounted(() => {
  const selected = buttons().find((b) => b.getAttribute('aria-pressed') === 'true');
  (selected ?? buttons()[0])?.focus();
});

// Escape closes; Tab stays inside the dialog.
function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault();
    emit('close');
  } else if (event.key === 'Tab') {
    const all = buttons();
    const first = all[0];
    const last = all[all.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
}
</script>
