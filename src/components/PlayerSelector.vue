<template>
    <div class="dropdown-wrapper">
        <div class="p1-circle small-tile"/>
        <select :disabled="optionsDisabled" :value="modelValue" @change="onChange">
            <option>Human</option>
            <option>AI</option>
        </select>
    </div>
</template>

<script lang="ts">
export type PlayerOption = 'Human' | 'AI';
</script>

<script setup lang="ts">
defineProps<{
  optionsDisabled: boolean;
  modelValue: PlayerOption;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: PlayerOption];
}>();

function onChange(event: Event) {
  emit('update:modelValue', (event.target as HTMLSelectElement).value as PlayerOption);
}
</script>
