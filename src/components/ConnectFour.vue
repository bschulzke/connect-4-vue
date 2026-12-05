<template>
  <div :class="['app', `theme-${theme}`]" :data-theme="theme" :style="{ '--p1': playerOneColor, '--p2': playerTwoColor }">
    <h1 class="app-title"><span class="title-mark" aria-hidden="true"><span class="piece-1"></span><span class="piece-2"></span></span>Connect Four</h1>
    <ThemeSwitcher v-model="theme" class="app-theme"/>

    <PlayerPanel class="app-p1" :player="1" v-model:type="playerOneOption" v-model:level="playerOneLevel"
      :optionsDisabled="optionsDisabled" :active="player === 1" :thinking="thinking && player === 1"
      @pickColor="(el) => openColorPicker(1, el)"/>
    <PlayerPanel class="app-p2" :player="2" v-model:type="playerTwoOption" v-model:level="playerTwoLevel"
      :optionsDisabled="optionsDisabled" :active="player === 2" :thinking="thinking && player === 2"
      @pickColor="(el) => openColorPicker(2, el)"/>

    <div class="app-status">
      <p v-if="!gameOver" :class="['turn-text', `turn-${player}`, { thinking }]">{{ turnText }}</p>
      <div class="victory-text">{{ victoryText }}</div>
      <p class="status-detail">{{ statusDetail }}<span class="keyboard-tip"> · ← → to choose, Enter to drop</span></p>
    </div>

    <div class="app-board">
      <div class="column-markers column-markers-top" aria-hidden="true">
        <div v-for="(_col, colIndex) in game" :key="colIndex" class="column-marker">
          <span v-if="boardFocused && selectedCol === colIndex" :class="['selected-marker', `piece-${player || 1}`]"></span>
        </div>
      </div>
      <div
        class="connect-four"
        role="listbox"
        tabindex="0"
        aria-label="Board"
        aria-describedby="board-instructions"
        aria-orientation="horizontal"
        :aria-activedescendant="`board-col-${selectedCol}`"
        :aria-disabled="!acceptsInput"
        @keydown="onBoardKeydown"
        @focus="boardFocused = true"
        @blur="boardFocused = false">
        <div
          v-for="(col, colIndex) in game" :key="colIndex"
          @click="playerMove(colIndex)"
          :id="`board-col-${colIndex}`"
          role="option"
          :aria-selected="selectedCol === colIndex"
          :aria-disabled="!isValidMove(game, colIndex)"
          :aria-label="columnLabel(colIndex)"
          :class="['column', {
            playable: acceptsInput && isValidMove(game, colIndex),
            hint: hint === colIndex,
            selected: boardFocused && selectedCol === colIndex,
          }]">
          <div v-for="(_cell, rowIndex) in col" :key="rowIndex"
            :class="['circle', {
              p1: game[colIndex][rowIndex] === 1,
              p2: game[colIndex][rowIndex] === 2,
              faded: gameOver,
              'last-move': mostRecent[0] === colIndex && mostRecent[1] === rowIndex,
            }]"/>
        </div>
      </div>
      <div class="column-markers column-markers-bottom" aria-hidden="true">
        <div v-for="(_col, colIndex) in game" :key="colIndex" class="column-marker">
          <span class="column-number">{{ colIndex + 1 }}</span>
          <span v-if="hint === colIndex" class="hint-marker"><font-awesome-icon icon="fa-solid fa-lightbulb"/> Hint</span>
        </div>
      </div>
    </div>

    <div class="app-actions">
      <button type="button" :disabled="buttonDisabled" class="button restart-button" @click="startOrRestart">{{ buttonText }}</button>
      <button type="button" class="button hint-button" aria-label="Hint" :disabled="!hintAvailable" @click="getHint">
        <font-awesome-icon icon="fa-solid fa-lightbulb"/><span aria-hidden="true">Hint</span>
      </button>
    </div>

    <a class="app-source github-link" href="https://github.com/bschulzke/connect-4-vue" target="_blank" rel="noopener noreferrer"
      aria-label="Source code on GitHub (opens in a new tab)"><font-awesome-icon icon="fa-brands fa-github"/><span aria-hidden="true">Source</span></a>

    <p id="board-instructions" class="visually-hidden">
      Left and Right arrows choose a column, Home and End jump to the first and last open column, Enter or Space drops a piece.
    </p>
    <div class="visually-hidden" role="status" aria-live="polite" aria-atomic="true" data-testid="announcer">{{ announcement }}</div>

    <div @click="closeColorPicker" v-if="colorPicker" class="overlay">
      <ColorPicker v-if="colorPicker === 1" :player="1" :colorOptions="p1ColorOptions" :playerColor="playerOneColor"
        @color="(color) => playerOneColor = color" @close="closeColorPicker"/>
      <ColorPicker v-if="colorPicker === 2" :player="2" :colorOptions="p2ColorOptions" :playerColor="playerTwoColor"
        @color="(color) => playerTwoColor = color" @close="closeColorPicker"/>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, reactive, ref, toRaw, watch, watchEffect } from 'vue';
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome';
import ColorPicker from './ColorPicker.vue';
import PlayerPanel, { type PlayerOption } from './PlayerPanel.vue';
import ThemeSwitcher from './ThemeSwitcher.vue';
import { PALETTES, THEMES, THEME_STORAGE_KEY, initialTheme, type Theme } from '../theme.ts';
import {
  type Board,
  type Cell,
  COLS,
  emptyBoard,
  getRowForMove,
  getValidMoves,
  hasAnyPiece,
  isValidMove,
} from '../game/board.ts';
import { gameStatus } from '../game/status.ts';
import { playerName } from '../game/players.ts';
import type { Level } from '../ai/alphaBeta.ts';
import type { AgentReply, AgentRequest } from '../ai/chooseMove.ts';
// The worker is bundled into this script and started from a blob: URL, not
// fetched from its own file. In an iframe sandboxed without
// allow-same-origin the page's origin is opaque, and browsers refuse
// new Worker(url) for a file from the server ("cannot be accessed from
// origin 'null'"), but allow a blob the page made itself.
import AgentWorker from '../ai/agent.worker.ts?worker&inline';

function createWorker(): Worker {
  return new AgentWorker();
}

let worker = createWorker();
onBeforeUnmount(() => worker.terminate());

const game = ref<Board>(emptyBoard());
const redPlayer = ref(true);
const mostRecent = ref<[number, number]>([-1, -1]);
const playerOneOption = ref<PlayerOption>('Human');
const playerTwoOption = ref<PlayerOption>('AI');
const isLoading = ref(false);
/** The request in flight is for a hint, not the AI's move. */
const hintPending = ref(false);
const playerOneLevel = ref<Level>(1);
const playerTwoLevel = ref<Level>(1);
/** Whose colour picker is open, if any. */
const colorPicker = ref<0 | 1 | 2>(0);
const hint = ref<AgentReply | null>(null);

// --- theme ---------------------------------------------------------------------

// localStorage can be missing or throw (e.g. in a sandboxed iframe), so the
// theme just isn't remembered there.
function savedTheme(): string | null {
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    return null;
  }
}

const theme = ref<Theme>(initialTheme(window.location.search, savedTheme()));

watchEffect(() => {
  // On <html> too, so the page background around the app matches.
  document.documentElement.dataset.theme = theme.value;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme.value);
  } catch {
    // Not remembered; nothing else depends on it.
  }
});

/** Each theme's piece colours, remembered separately for this visit. */
const colors = reactive(Object.fromEntries(
  THEMES.map((t) => [t, [...PALETTES[t].defaults]]),
) as Record<Theme, [string, string]>);

const playerOneColor = computed({
  get: () => colors[theme.value][0],
  set: (color: string) => { colors[theme.value][0] = color; },
});
const playerTwoColor = computed({
  get: () => colors[theme.value][1],
  set: (color: string) => { colors[theme.value][1] = color; },
});
const colorOptions = computed(() => PALETTES[theme.value].options);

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
/** Whether a click or key press on the board would be acted on (playerMove's check, plus game over). */
const acceptsInput = computed(() => boardUnlocked.value && !gameOver.value);
/** getHint's check, so the button is disabled exactly when a press would be ignored. */
const hintAvailable = computed(() => boardUnlocked.value && !gameOver.value);

/** The AI is working out a move (not a hint). */
const thinking = computed(() => isLoading.value && !hintPending.value && !gameOver.value);
const moveNumber = computed(() => game.value.flat().filter((cell) => cell !== 0).length + 1);
const turnText = computed(() => {
  const name = playerName(player.value);
  if (thinking.value) return `${name} is thinking`;
  if (!gameStarted.value && aiStarts.value) return 'Press Start to begin';
  return `${name} to move`;
});
const statusDetail = computed(() => (gameOver.value ? 'Game over' : `Move ${moveNumber.value}`));

const p1ColorOptions = computed(() => colorOptions.value.filter((color) => color !== playerTwoColor.value));
const p2ColorOptions = computed(() => colorOptions.value.filter((color) => color !== playerOneColor.value));

// --- actions -------------------------------------------------------------------

function request(level: Level): AgentRequest {
  return [getValidMoves(game.value), toRaw(game.value), player.value, otherPlayer.value, level];
}

function makeMove(colIndex: AgentReply) {
  if (colIndex !== undefined && !gameOver.value && isValidMove(game.value, colIndex)) {
    announce(`${playerName(player.value)}, column ${colIndex + 1}`);
    placeTile(colIndex);
    if (gameOver.value) {
      announce(victoryText.value);
    }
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
  hintPending.value = false;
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
  hintPending.value = true;
  worker.onmessage = (e: MessageEvent<AgentReply>) => {
    hint.value = e.data;
    isLoading.value = false;
    hintPending.value = false;
    if (e.data !== undefined) {
      announce(`Hint: column ${e.data + 1}`);
    }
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
  announce(`${playerName(player.value)} is thinking…`);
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

// --- screen-reader announcements ------------------------------------------------

/**
 * Text of the polite live region. Messages from one turn of the event loop
 * (a move, then "is thinking" or the result) are joined into one update, so
 * a later one doesn't cut off an earlier one before it is read.
 */
const announcement = ref('');
let pending: string[] = [];

function announce(message: string) {
  if (pending.length === 0) {
    queueMicrotask(() => {
      announcement.value = pending.join('. ');
      pending = [];
    });
  }
  pending.push(message);
}

// --- keyboard play --------------------------------------------------------------

/** The column the keyboard points at. It skips full columns. */
const selectedCol = ref(3);
const boardFocused = ref(false);

/** The open column nearest to `col` (the first one to the right on a tie), or `col` if none is open. */
function nearestOpenColumn(col: number): number {
  for (let distance = 0; distance < COLS; distance++) {
    for (const c of [col + distance, col - distance]) {
      if (c >= 0 && c < COLS && isValidMove(game.value, c)) {
        return c;
      }
    }
  }
  return col;
}

/** The next open column from `col` in direction `step`, or `col` if there is none. */
function nextOpenColumn(col: number, step: 1 | -1): number {
  for (let c = col + step; c >= 0 && c < COLS; c += step) {
    if (isValidMove(game.value, c)) {
      return c;
    }
  }
  return col;
}

// Keep the selection off full columns as the board fills up.
watch(game, () => {
  if (!isValidMove(game.value, selectedCol.value)) {
    selectedCol.value = nearestOpenColumn(selectedCol.value);
  }
}, { deep: true });

function onBoardKeydown(event: KeyboardEvent) {
  const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter', ' '];
  if (!keys.includes(event.key) || event.altKey || event.ctrlKey || event.metaKey) {
    return;
  }
  event.preventDefault();
  // Ignored while the AI is thinking or the game is over, like clicks.
  if (!acceptsInput.value) {
    return;
  }
  switch (event.key) {
    case 'ArrowLeft':
      selectedCol.value = nextOpenColumn(selectedCol.value, -1);
      break;
    case 'ArrowRight':
      selectedCol.value = nextOpenColumn(selectedCol.value, 1);
      break;
    case 'Home':
      selectedCol.value = nextOpenColumn(-1, 1);
      break;
    case 'End':
      selectedCol.value = nextOpenColumn(COLS, -1);
      break;
    default:
      playerMove(selectedCol.value);
  }
}

/** What a screen reader says for a column: its pieces from the bottom up, then any marks. */
function columnLabel(colIndex: number): string {
  const cells = game.value[colIndex].slice().reverse();
  const pieces = cells.filter((cell) => cell !== 0).map((cell) => playerName(cell));
  const empty = cells.length - pieces.length;
  const parts = [`Column ${colIndex + 1}`];
  parts.push(pieces.length ? pieces.join(', ') : 'empty');
  if (pieces.length && empty) {
    parts.push(`${empty} empty`);
  } else if (!empty) {
    parts.push('full');
  }
  if (mostRecent.value[0] === colIndex) {
    parts.push('last move');
  }
  if (hint.value === colIndex) {
    parts.push('hint');
  }
  return parts.join(', ');
}

// --- colour picker --------------------------------------------------------------

let colorPickerOpener: HTMLElement | null = null;

function openColorPicker(which: 1 | 2, opener: HTMLElement) {
  colorPickerOpener = opener;
  colorPicker.value = which;
}

function closeColorPicker() {
  colorPicker.value = 0;
  const opener = colorPickerOpener;
  colorPickerOpener = null;
  void nextTick(() => opener?.focus());
}
</script>
