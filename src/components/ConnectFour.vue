<template>
  <div :style="{
    '--p1': playerOneColor,
    '--p2': playerTwoColor,
    '--border': border,
    '--green': green,
    '--green-hover': greenHover,
    '--white': white,
    '--overlay': overlay,
    '--grey': grey,
    '--text-color': textColor
  }">
  <font-awesome-icon :disabled="!humanTurn" role="button" @click="getHint" icon="fa-solid fa-lightbulb" />
  <a href="https://github.com/bschulzke/connect-4-vue" target="_blank"><font-awesome-icon icon="fa-brands fa-github" /></a>
    <div @click="playerOneColorPicker = false; playerTwoColorPicker = false;" v-if="playerOneColorPicker || playerTwoColorPicker" class="overlay">
      <ColorPicker v-if="playerOneColorPicker" :colorOptions="p1ColorOptions" :playerColor="playerOneColor"
        @color="(color) => playerOneColor = color" @close="playerOneColorPicker = false"/>
      <ColorPicker v-if="playerTwoColorPicker" :colorOptions="p2ColorOptions" :playerColor="playerTwoColor"
        @color="(color) => playerTwoColor = color" @close="playerTwoColorPicker = false"/>
    </div>
    <div class="options">
    <div class="player-selection">
      <PlayerSelector :optionsDisabled="optionsDisabled" v-model="playerOneOption"/>
      <DifficultySlider v-if="playerOneOption === 'AI'" :optionsDisabled="optionsDisabled" v-model="playerOneLevel"/>
    </div>
    <button :disabled="buttonDisabled" class="button" role="button" @click="startOrRestart">{{ buttonText }}</button>
    <div class="player-selection">
      <PlayerSelector :optionsDisabled="optionsDisabled" v-model="playerTwoOption"/>
      <DifficultySlider v-if="playerTwoOption === 'AI'" :optionsDisabled="optionsDisabled" v-model="playerTwoLevel"/>
    </div>
  </div>
  <div class="loader-wrapper">
    <div v-if="isLoading || (!humanTurn && gameStarted && !gameOver)" class="throbber-loader"></div>
  </div>
  <div class="victory-text">{{ victoryText }}</div>
  <div class="connect-four">
    <div
    @click="playerMove(colIndex)"
    v-for="(col, colIndex) in game" v-bind:key="colIndex" id="col-0"
    :class="['column',
    {'y': validateYellow && isValidMove(game, colIndex)},
    {'r': validateRed && isValidMove(game, colIndex)},
    {'hint': hint === colIndex}
    ]">
      <div v-for="(_cell, rowIndex) in col" v-bind:key="rowIndex"
      :class="[
        {p1: game[colIndex][rowIndex] === 1, p2: game[colIndex][rowIndex] === 2, faded: gameOver,
          'green-border': mostRecent[0] === colIndex && mostRecent[1] === rowIndex},
         'circle'
         ]"/>
    </div>
  </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, toRaw } from 'vue';
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome';
import ColorPicker from './ColorPicker.vue';
import PlayerSelector, { type PlayerOption } from './PlayerSelector.vue';
import DifficultySlider from './DifficultySlider.vue';
import {
  type Board,
  type Cell,
  emptyBoard,
  getRowForMove,
  getValidMoves,
  hasAnyPiece,
  isValidMove,
} from '../game/board.ts';
import { gameStatus } from '../game/status.ts';
import type { Level } from '../ai/alphaBeta.ts';
import type { AgentReply, AgentRequest } from '../ai/chooseMove.ts';

function createWorker(): Worker {
  return new Worker(new URL('../ai/agent.worker.ts', import.meta.url), { type: 'module' });
}

let worker = createWorker();
onBeforeUnmount(() => worker.terminate());

const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;

const game = ref<Board>(emptyBoard());
const redPlayer = ref(true);
const mostRecent = ref<[number, number]>([-1, -1]);
const playerOneOption = ref<PlayerOption>('Human');
const playerTwoOption = ref<PlayerOption>('AI');
const isLoading = ref(false);
const playerOneLevel = ref<Level>(1);
const playerTwoLevel = ref<Level>(1);
const playerOneColorPicker = ref(false);
const playerTwoColorPicker = ref(false);
const greenHover = '#50cc9f';
const white = '#FFFFFF';
const overlay = 'rgba(0, 0, 0, 0.5)';
const grey = 'rgb(157, 157, 157)';
const playerOneColor = ref('rgb(255, 45, 45)');
const playerTwoColor = ref('rgb(255, 255, 121)');
const colorOptions = ['rgb(255, 45, 45)', 'rgb(255, 255, 121)', '#E6E6FA', '#f88379', '#9FE2BF', '#89cff0'];
const hint = ref<AgentReply | null>(null);

// --- derived state -----------------------------------------------------------

const status = computed(() => gameStatus(game.value));
const gameOver = computed(() => status.value.gameOver);
const victoryText = computed(() => status.value.victoryText);
const gameStarted = computed(() => hasAnyPiece(game.value));

/** The player to move, or 0 once the game is over. */
const player = computed<Cell>(() => {
  if (gameOver.value) {
    return 0;
  }
  return redPlayer.value ? 1 : 2;
});
const otherPlayer = computed<Cell>(() => (redPlayer.value ? 2 : 1));
const playerDepth = computed(() => (redPlayer.value ? playerOneLevel.value : playerTwoLevel.value));

const validateYellow = computed(() => player.value === 2 && playerTwoOption.value === 'Human');
const validateRed = computed(() => player.value === 1 && playerOneOption.value === 'Human');
const aiStarts = computed(() => playerOneOption.value !== 'Human');
const buttonDisabled = computed(() => !gameStarted.value && !aiStarts.value);
const buttonText = computed(() => (aiStarts.value && !gameStarted.value ? 'Start' : 'Restart'));
const humanTurn = computed(() => {
  if (!gameStarted.value) {
    return true;
  }
  return redPlayer.value ? playerOneOption.value === 'Human' : playerTwoOption.value === 'Human';
});
const boardUnlocked = computed(() => !isLoading.value && humanTurn.value);
const optionsDisabled = computed(() => gameStarted.value && !gameOver.value);

const green = prefersDark ? 'rgb(56, 167, 126)' : '#5df0ba';
const border = prefersDark ? '#FFFFFF' : 'rgb(157, 157, 157)';
const textColor = prefersDark ? '#FFFFFF' : 'black';

const p1ColorOptions = computed(() => colorOptions.filter((color) => color !== playerTwoColor.value));
const p2ColorOptions = computed(() => colorOptions.filter((color) => color !== playerOneColor.value));

// --- actions -------------------------------------------------------------------

function request(level: Level): AgentRequest {
  return [getValidMoves(game.value), toRaw(game.value), player.value, otherPlayer.value, level];
}

function makeMove(colIndex: AgentReply) {
  if (colIndex !== undefined && !gameOver.value && isValidMove(game.value, colIndex)) {
    placeTile(colIndex);
    redPlayer.value = !redPlayer.value;
    if (redPlayer.value && playerOneOption.value !== 'Human' && !gameOver.value) {
      agentMove();
    } else if (!redPlayer.value && playerTwoOption.value !== 'Human' && !gameOver.value) {
      agentMove();
    }
  } else {
    restartWorker();
  }
  hint.value = null;
}

function restartWorker() {
  worker.terminate();
  worker = createWorker();
  // The terminated worker will never reply, so nothing is pending any more.
  isLoading.value = false;
}

function playerMove(colIndex: number) {
  if (boardUnlocked.value) {
    makeMove(colIndex);
  }
}

function getHint() {
  // Only on a human's turn with nothing pending: a request sent while the AI
  // is thinking would replace its reply handler, and after the game is over
  // there is no player to give a hint to.
  if (!boardUnlocked.value || gameOver.value) {
    return;
  }
  worker.postMessage(request(5));
  isLoading.value = true;
  worker.onmessage = (e: MessageEvent<AgentReply>) => {
    hint.value = e.data;
    isLoading.value = false;
  };
}

function resetGame() {
  redPlayer.value = true;
  mostRecent.value = [-1, -1];
  restartWorker();
  game.value = emptyBoard();
}

function startOrRestart() {
  if (playerOneOption.value === 'Human' || gameStarted.value) {
    resetGame();
  } else if (!isLoading.value) {
    // The AI's opening move may still be on its way; asking again would
    // make it reply twice.
    agentMove();
  }
  hint.value = null;
}

function agentMove() {
  worker.postMessage(request(playerDepth.value));
  isLoading.value = true;
  worker.onmessage = (e: MessageEvent<AgentReply>) => {
    makeMove(e.data);
    isLoading.value = false;
  };
}

function placeTile(colIndex: number) {
  const rowIndex = getRowForMove(game.value, colIndex);
  if (rowIndex !== undefined) {
    mostRecent.value[0] = colIndex;
    mostRecent.value[1] = rowIndex;
    game.value[colIndex][rowIndex] = player.value;
  }
}
</script>
