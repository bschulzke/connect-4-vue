<template>
  <ConnectFour/>
</template>

<script setup lang="ts">
import ConnectFour from './components/ConnectFour.vue';

import { library, type IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { faX, faLightbulb } from '@fortawesome/free-solid-svg-icons';
import { faGithub } from '@fortawesome/free-brands-svg-icons';

// free-brands-svg-icons is still v5 (unchanged from 2023) while the core is v6;
// the icon data has the same shape at runtime, only the type declarations differ.
library.add(faX, faLightbulb, faGithub as unknown as IconDefinition);
</script>

<style>
#app {
  font-family: Avenir, Helvetica, Arial, sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  text-align: center;
  color: #2c3e50;
  height: 100%;
  width: 100%;
}

@media (prefers-color-scheme: dark) { 
  body {
    color: white; 
    background: rgb(19, 19, 19) 
  }
}

</style>
