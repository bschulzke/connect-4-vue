<template>
  <ConnectFour/>
</template>

<script setup lang="ts">
import ConnectFour from './components/ConnectFour.vue';

import { library, type IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { faX, faCheck, faLightbulb, faSliders } from '@fortawesome/free-solid-svg-icons';
import { faGithub } from '@fortawesome/free-brands-svg-icons';

// free-brands-svg-icons is still v5 (unchanged from 2023) while the core is v6;
// the icon data has the same shape at runtime, only the type declarations differ.
library.add(faX, faCheck, faLightbulb, faSliders, faGithub as unknown as IconDefinition);
</script>
