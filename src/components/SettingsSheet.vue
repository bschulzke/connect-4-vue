<template>
  <div class="sheet-overlay" @click.self="emit('close')">
    <section ref="sheet" class="settings-sheet" role="dialog" aria-modal="true" aria-labelledby="settings-title"
      tabindex="-1" @keydown="onKeydown">
      <div class="sheet-handle" aria-hidden="true"></div>
      <div class="sheet-header">
        <h2 id="settings-title" class="sheet-title">Settings</h2>
        <button type="button" class="close-button" aria-label="Close settings" @click="emit('close')">
          <font-awesome-icon icon="fa-solid fa-x"/>
        </button>
      </div>
      <slot/>
    </section>
  </div>
</template>

<script setup lang="ts">
import { onMounted, useTemplateRef } from 'vue';
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome';

const emit = defineEmits<{ close: [] }>();

const sheet = useTemplateRef<HTMLElement>('sheet');

// Opens with focus on the sheet itself, so screen readers announce "Settings, dialog".
onMounted(() => sheet.value?.focus());

function focusable(): HTMLElement[] {
  const selector = 'button:not([disabled]), a[href], input:not([disabled]):not([type="radio"]), input[type="radio"]:checked:not([disabled])';
  return Array.from(sheet.value?.querySelectorAll<HTMLElement>(selector) ?? []);
}

// Escape closes; Tab stays inside the sheet.
function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault();
    emit('close');
    return;
  }
  if (event.key !== 'Tab') return;
  const all = focusable();
  if (all.length === 0) return;
  const first = all[0];
  const last = all[all.length - 1];
  const active = document.activeElement;
  if (event.shiftKey && (active === first || active === sheet.value)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
}
</script>
