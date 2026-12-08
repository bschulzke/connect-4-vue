<template>
  <div ref="appEl" :class="['app', `theme-${theme}`, { compact, reviewing: activeReview }]" :data-theme="theme" :style="{ '--p1': playerOneColor, '--p2': playerTwoColor }">
    <h1 class="app-title"><span class="title-mark" aria-hidden="true"><span class="piece-1"></span><span class="piece-2"></span></span>Connect Four</h1>

    <template v-if="!compact">
      <ThemeSwitcher v-model="theme" class="app-theme"/>
      <PlayerPanel class="app-p1" :player="1" v-model:type="playerOneOption" v-model:level="playerOneLevel"
        :optionsDisabled="optionsDisabled" :active="player === 1" :thinking="thinking && player === 1"
        @pickColor="(el) => openColorPicker(1, el)"/>
      <PlayerPanel class="app-p2" :player="2" v-model:type="playerTwoOption" v-model:level="playerTwoLevel"
        :optionsDisabled="optionsDisabled" :active="player === 2" :thinking="thinking && player === 2"
        @pickColor="(el) => openColorPicker(2, el)"/>
    </template>
    <template v-else>
      <button type="button" class="button settings-button app-settings" aria-haspopup="dialog"
        @click="openSettings($event.currentTarget as HTMLElement)">
        <font-awesome-icon icon="fa-solid fa-sliders"/><span>Settings</span>
      </button>
      <div class="player-chips app-chips">
        <button v-for="chip in chips" :key="chip.player" type="button" aria-haspopup="dialog"
          :class="['player-chip', `player-chip-${chip.player}`, { active: chip.active }]"
          @click="openSettings($event.currentTarget as HTMLElement)">
          <span :class="['chip-piece', `piece-${chip.player}`]" aria-hidden="true"></span>
          <!-- Its name is its visible text, joined up for screen readers: "You, To move. Open settings". -->
          <span class="chip-text"><span class="chip-label">{{ chip.label }}</span><span class="visually-hidden">, </span><span class="chip-sub">{{ chip.sub }}</span><span class="visually-hidden">. Open settings</span></span>
        </button>
      </div>
    </template>

    <div class="app-status">
      <template v-if="activeReview && currentStep">
        <p class="review-title">Review <span class="review-count">· {{ reviewStep + 1 }} of {{ reviewSteps.length }}</span></p>
        <p class="review-text">{{ currentStep.text }}</p>
      </template>
      <template v-else>
        <p v-if="!gameOver" :class="['turn-text', `turn-${player}`, { thinking }]">{{ turnText }}</p>
        <div class="victory-text">{{ victoryText }}</div>
        <p class="status-detail">{{ statusDetail }}<span class="keyboard-tip"> · ← → to choose, Enter to drop</span></p>
      </template>
    </div>

    <div class="app-board">
      <div class="column-markers column-markers-top" aria-hidden="true">
        <div v-for="(_col, colIndex) in shownBoard" :key="colIndex" class="column-marker">
          <span v-if="previewCol === colIndex" :class="['selected-marker', `piece-${player || 1}`]"></span>
        </div>
      </div>
      <div
        ref="boardEl"
        class="connect-four"
        role="listbox"
        tabindex="0"
        aria-label="Board"
        aria-describedby="board-instructions"
        aria-orientation="horizontal"
        :aria-activedescendant="`board-col-${selectedCol}`"
        :aria-disabled="!acceptsInput"
        @keydown="onBoardKeydown"
        @focus="onBoardFocus"
        @blur="boardFocused = false"
        @click="onBoardClick"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerCancel"
        @pointerleave="onPointerLeave">
        <div
          v-for="(col, colIndex) in shownBoard" :key="colIndex"
          :id="`board-col-${colIndex}`"
          role="option"
          :aria-selected="selectedCol === colIndex"
          :aria-disabled="!isValidMove(shownBoard, colIndex)"
          :aria-label="columnLabel(colIndex)"
          :class="['column', {
            playable: acceptsInput && isValidMove(game, colIndex),
            hint: hint === colIndex,
            selected: previewCol === colIndex,
            'review-better': currentStep?.better.includes(colIndex),
            'review-played': currentStep?.played === colIndex,
          }]">
          <div v-for="(_cell, rowIndex) in col" :key="rowIndex"
            :class="['circle', {
              p1: shownBoard[colIndex][rowIndex] === 1,
              p2: shownBoard[colIndex][rowIndex] === 2,
              faded: gameOver && !activeReview,
              'last-move': shownLast[0] === colIndex && shownLast[1] === rowIndex,
            }]"/>
        </div>
      </div>
      <div class="column-markers column-markers-bottom" aria-hidden="true">
        <div v-for="(_col, colIndex) in shownBoard" :key="colIndex" class="column-marker">
          <span class="column-number">{{ colIndex + 1 }}</span>
          <span v-if="hint === colIndex" class="hint-marker"><font-awesome-icon icon="fa-solid fa-lightbulb"/> Hint</span>
          <!-- A tick for a better column, a cross for the one played: words don't fit
               under neighbouring columns, and the review text names the columns. -->
          <span v-else-if="currentStep?.better.includes(colIndex)" class="hint-marker review-marker review-marker-better"><font-awesome-icon icon="fa-solid fa-check"/></span>
          <span v-else-if="currentStep?.played === colIndex" class="hint-marker review-marker review-marker-played"><font-awesome-icon icon="fa-solid fa-x"/></span>
        </div>
      </div>
    </div>

    <div :class="['app-actions', { reviewing: activeReview }]">
      <template v-if="activeReview">
        <button ref="reviewBackEl" type="button" class="button review-back" :disabled="reviewStep === 0" @click="reviewStep--">Back</button>
        <button ref="reviewNextEl" type="button" class="button review-next" :disabled="reviewStep >= reviewSteps.length - 1" @click="reviewStep++">Next</button>
        <button ref="reviewDoneEl" type="button" class="button review-done" @click="exitReview">Done</button>
      </template>
      <template v-else>
        <button type="button" :disabled="buttonDisabled" class="button restart-button" @click="startOrRestart">{{ buttonText }}</button>
        <!-- After a game the hint has nothing to do, so a review takes its place when there is one. -->
        <button v-if="gameOver && review" ref="reviewButtonEl" type="button" class="button review-button" @click="enterReview">Review</button>
        <button v-else type="button" class="button hint-button" aria-label="Hint" :disabled="!hintAvailable" @click="getHint">
          <font-awesome-icon icon="fa-solid fa-lightbulb"/><span aria-hidden="true">Hint</span>
        </button>
      </template>
    </div>

    <a v-if="!compact" class="app-source github-link" href="https://github.com/bschulzke/connect-4-vue" target="_blank" rel="noopener noreferrer"
      aria-label="Source code on GitHub (opens in a new tab)"><font-awesome-icon icon="fa-brands fa-github"/><span aria-hidden="true">Source</span></a>

    <p id="board-instructions" class="visually-hidden">
      Left and Right arrows choose a column, Home and End jump to the first and last open column, Enter or Space drops a piece.
    </p>
    <div class="visually-hidden" role="status" aria-live="polite" aria-atomic="true" data-testid="announcer">{{ announcement }}</div>

    <SettingsSheet v-if="compact && settingsOpen" @close="closeSettings">
      <div class="sheet-section">
        <h3 class="sheet-label">Theme</h3>
        <ThemeSwitcher v-model="theme"/>
      </div>
      <div class="sheet-section">
        <div class="sheet-row">
          <h3 class="sheet-label">Players</h3>
          <p v-if="optionsDisabled" class="sheet-note">Locked during a game · Restart to change</p>
        </div>
        <PlayerPanel :player="1" v-model:type="playerOneOption" v-model:level="playerOneLevel"
          :optionsDisabled="optionsDisabled" :active="player === 1" :thinking="thinking && player === 1"
          :colorOptions="p1ColorOptions" v-model:color="playerOneColor"/>
        <PlayerPanel :player="2" v-model:type="playerTwoOption" v-model:level="playerTwoLevel"
          :optionsDisabled="optionsDisabled" :active="player === 2" :thinking="thinking && player === 2"
          :colorOptions="p2ColorOptions" v-model:color="playerTwoColor"/>
      </div>
      <a class="github-link sheet-source" href="https://github.com/bschulzke/connect-4-vue" target="_blank" rel="noopener noreferrer"
        aria-label="Source code on GitHub (opens in a new tab)"><font-awesome-icon icon="fa-brands fa-github"/><span aria-hidden="true">Source on GitHub</span></a>
    </SettingsSheet>

    <div @click="closeColorPicker" v-if="colorPicker" class="overlay">
      <ColorPicker v-if="colorPicker === 1" :player="1" :colorOptions="p1ColorOptions" :playerColor="playerOneColor"
        @color="(color) => playerOneColor = color" @close="closeColorPicker"/>
      <ColorPicker v-if="colorPicker === 2" :player="2" :colorOptions="p2ColorOptions" :playerColor="playerTwoColor"
        @color="(color) => playerTwoColor = color" @close="closeColorPicker"/>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, toRaw, useTemplateRef, watch, watchEffect } from 'vue';
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome';
import ColorPicker from './ColorPicker.vue';
import PlayerPanel, { type PlayerOption } from './PlayerPanel.vue';
import ThemeSwitcher from './ThemeSwitcher.vue';
import SettingsSheet from './SettingsSheet.vue';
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
import type { Level } from '../ai/levels.ts';
import type { AgentReply, AgentRequest } from '../ai/chooseMove.ts';
import type { GameReview } from '../ai/review.ts';
import type { ReviewRequest } from '../ai/review.worker.ts';
// The worker is bundled into this script and started from a blob: URL, not
// fetched from its own file. In an iframe sandboxed without
// allow-same-origin the page's origin is opaque, and browsers refuse
// new Worker(url) for a file from the server ("cannot be accessed from
// origin 'null'"), but allow a blob the page made itself.
import AgentWorker from '../ai/agent.worker.ts?worker&inline';
import ReviewWorker from '../ai/review.worker.ts?worker&inline';

function createWorker(): Worker {
  return new AgentWorker();
}

let worker = createWorker();
onBeforeUnmount(() => worker.terminate());

const game = ref<Board>(emptyBoard());
/** The columns played this game, Player One first (for the review). */
const moves = ref<number[]>([]);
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
/** The finished game's review, once ready, if it found a move to show. */
const review = ref<GameReview | null>(null);
/** The review being shown on the board, and which of its steps. */
const activeReview = ref<GameReview | null>(null);
const reviewStep = ref(0);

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
  // Before the first move it's Player One's turn: a human's, or the AI's,
  // which waits for Start.
  if (!gameStarted.value) {
    return playerOneOption.value === 'Human';
  }
  return redPlayer.value ? playerOneOption.value === 'Human' : playerTwoOption.value === 'Human';
});
const boardUnlocked = computed(() => !isLoading.value && humanTurn.value);
const optionsDisabled = computed(() => (gameStarted.value && !gameOver.value) || activeReview.value !== null);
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
    moves.value.push(colIndex);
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
  stopReview();
  redPlayer.value = true;
  mostRecent.value = [-1, -1];
  restartWorker();
  game.value = emptyBoard();
  moves.value = [];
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

// --- game review -----------------------------------------------------------------
//
// When a game ends with a human on the losing side, or drawn, their moves are
// reviewed in a separate worker (src/ai/review.ts). If the review finds the
// move that decided the game, a Review button takes the hint's place. It's
// only an offer: Restart works as before, and nothing waits for the review.

let reviewWorker: Worker | null = null;

function isHuman(p: Cell): boolean {
  return (p === 1 ? playerOneOption.value : playerTwoOption.value) === 'Human';
}

function stopReview() {
  reviewWorker?.terminate();
  reviewWorker = null;
  review.value = null;
  activeReview.value = null;
  reviewStep.value = 0;
}

watch(gameOver, (over) => {
  if (!over) return;
  stopReview();
  const s = status.value;
  // The human to review: the loser, or in a draw the first human.
  const candidates = ([1, 2] as Cell[]).filter((p) => isHuman(p) && !(p === 1 ? s.p1Wins : s.p2Wins));
  const player = candidates[0];
  if (!player) return;
  const worker = new ReviewWorker();
  reviewWorker = worker;
  worker.onmessage = (e: MessageEvent<GameReview>) => {
    worker.terminate();
    if (reviewWorker !== worker) return;
    reviewWorker = null;
    if (e.data.pivot) {
      review.value = e.data;
      announce('A review of your game is ready');
    }
  };
  worker.postMessage({ moves: [...moves.value], player } satisfies ReviewRequest);
});

interface ReviewStep {
  board: Board;
  /** The last piece placed, [column, row], or [-1, -1]. */
  last: [number, number];
  text: string;
  /** Columns to mark as better, and the column played (step 0 only). */
  better: number[];
  played: number | null;
}

function listColumns(cols: number[]): string {
  const names = cols.map((c) => String(c + 1));
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names.at(-1)}` : names[0] ?? '';
}

/** The board after `columns`, Player One first, and the last piece placed. */
function replay(columns: number[]): { board: Board; last: [number, number] } {
  const board = emptyBoard();
  let last: [number, number] = [-1, -1];
  columns.forEach((col, i) => {
    const row = getRowForMove(board, col);
    if (row === undefined) return;
    board[col][row] = i % 2 === 0 ? 1 : 2;
    last = [col, row];
  });
  return { board, last };
}

const reviewSteps = computed<ReviewStep[]>(() => {
  const r = activeReview.value;
  const pivot = r?.pivot;
  if (!r || !pivot) return [];
  const me = r.player;
  const them: Cell = me === 1 ? 2 : 1;
  const onlyHuman = !isHuman(them);
  const myName = onlyHuman ? 'You' : playerName(me);
  const theirName = playerName(them);
  const before = moves.value.slice(0, pivot.ply);
  const steps: ReviewStep[] = [];

  let better: string;
  if (pivot.check === 'solver') {
    const kept = pivot.before === 1 ? 'the win' : 'the draw';
    better = pivot.better.length
      ? `Column ${listColumns(pivot.better)} would have kept ${kept}${r.betterComplete ? '' : ', among others'}.`
      : `Another column would have kept ${kept}.`;
  } else {
    better = `Column ${listColumns(pivot.better)} would have avoided losing quickly.`;
  }
  steps.push({
    ...replay(before),
    text: `Move ${pivot.ply + 1}: ${myName} played column ${pivot.column + 1}. ${better}`,
    better: pivot.better,
    played: pivot.column,
  });

  let after: string;
  if (pivot.check === 'short-range') {
    const n = pivot.lossIn ?? 0;
    after = `After column ${pivot.column + 1}, ${theirName} wins in ${n} ${n === 1 ? 'move' : 'moves'}, whatever ${myName === 'You' ? 'you play' : `${myName} plays`}.`;
  } else if (pivot.after === -1) {
    after = `After column ${pivot.column + 1}, ${theirName} can force a win.`;
  } else {
    after = `After column ${pivot.column + 1}, the best ${myName === 'You' ? 'you' : myName} can get is a draw.`;
  }
  const played = [...before, pivot.column];
  steps.push({ ...replay(played), text: after, better: [], played: null });

  r.line.forEach((col, i) => {
    const mover = i % 2 === 0 ? them : me;
    const name = mover === me ? myName : theirName;
    const isLast = i === r.line.length - 1;
    played.push(col);
    let text = `${name}: column ${col + 1}.`;
    if (isLast && r.lineEndsInWin) text = `${name} ${name === 'You' ? 'win' : 'wins'} with column ${col + 1}.`;
    else if (isLast) text += ' And so on.';
    steps.push({ ...replay(played), text, better: [], played: null });
  });
  return steps;
});

const currentStep = computed<ReviewStep | null>(() => reviewSteps.value[reviewStep.value] ?? null);
/** What the board shows: the game, or the review's current step. */
const shownBoard = computed<Board>(() => currentStep.value?.board ?? game.value);
const shownLast = computed<[number, number]>(() => currentStep.value?.last ?? mostRecent.value);

const reviewButtonEl = useTemplateRef<HTMLButtonElement>('reviewButtonEl');
const reviewNextEl = useTemplateRef<HTMLButtonElement>('reviewNextEl');
const reviewBackEl = useTemplateRef<HTMLButtonElement>('reviewBackEl');
const reviewDoneEl = useTemplateRef<HTMLButtonElement>('reviewDoneEl');

function enterReview() {
  if (!review.value) return;
  activeReview.value = review.value;
  reviewStep.value = 0;
  void nextTick(() => reviewNextEl.value?.focus());
}

function exitReview() {
  activeReview.value = null;
  reviewStep.value = 0;
  announce('Review closed');
  void nextTick(() => reviewButtonEl.value?.focus());
}

watch([activeReview, reviewStep], () => {
  if (currentStep.value) announce(currentStep.value.text);
  // A disabled button can't keep focus: move it to the one that still works.
  void nextTick(() => {
    const focused = document.activeElement;
    if (focused === reviewNextEl.value && reviewNextEl.value?.disabled) reviewDoneEl.value?.focus();
    if (focused === reviewBackEl.value && reviewBackEl.value?.disabled) reviewNextEl.value?.focus();
  });
});

function onReviewKeydown(event: KeyboardEvent) {
  if (activeReview.value && event.key === 'Escape') {
    event.preventDefault();
    exitReview();
  }
}
onMounted(() => window.addEventListener('keydown', onReviewKeydown));
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onReviewKeydown);
  reviewWorker?.terminate();
});

// --- keyboard play --------------------------------------------------------------

/** The column the keyboard points at. It skips full columns. */
const selectedCol = ref(3);
const boardFocused = ref(false);
/** The board has focus from the keyboard (not from a tap or click), so its cursor shows. */
const keyboardMode = ref(false);

function onBoardFocus(event: FocusEvent) {
  boardFocused.value = true;
  keyboardMode.value = (event.target as HTMLElement).matches(':focus-visible');
}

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
  keyboardMode.value = true;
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

// --- mouse and touch -------------------------------------------------------------
//
// Mouse: hovering shows where a piece would land; a click drops it.
// Touch and pen: pressing aims, sliding left or right moves the aim, releasing
// drops. Dragging well above or below the board cancels. A quick tap drops at
// once. The board keeps touches that start on it (touch-action: none in CSS).

const boardEl = useTemplateRef<HTMLElement>('boardEl');
/** The column under the mouse or finger, if any. */
const aimCol = ref<number | null>(null);
/** The touch (or pen) currently aiming. */
let aimingPointer: number | null = null;
/** When a touch last ended, so the click that browsers send after it is ignored. */
let touchEndedAt = -Infinity;

/** Where the preview (ring and disc above the board) goes, if anywhere. */
const previewCol = computed<number | null>(() => {
  const aim = aimCol.value;
  if (aim !== null) {
    return acceptsInput.value && isValidMove(game.value, aim) ? aim : null;
  }
  return boardFocused.value && keyboardMode.value ? selectedCol.value : null;
});

function columnElements(): HTMLElement[] {
  return Array.from(boardEl.value?.querySelectorAll<HTMLElement>('.column') ?? []);
}

/** The column nearest to `x`, so the edges and the gaps between columns still aim. */
function columnAt(x: number): number | null {
  let best: number | null = null;
  let bestDistance = Infinity;
  columnElements().forEach((el, index) => {
    const rect = el.getBoundingClientRect();
    const distance = Math.abs(x - (rect.left + rect.width / 2));
    if (distance < bestDistance) {
      best = index;
      bestDistance = distance;
    }
  });
  return best;
}

/** False once a finger has gone well above or below the board: the aim is cancelled. */
function withinReach(y: number): boolean {
  const rect = boardEl.value?.getBoundingClientRect();
  if (!rect) return false;
  const margin = (rect.height / 6) * 0.75;
  return y >= rect.top - margin && y <= rect.bottom + margin;
}

function onPointerDown(event: PointerEvent) {
  keyboardMode.value = false;
  if (event.pointerType === 'mouse' || !event.isPrimary) return;
  aimingPointer = event.pointerId;
  try {
    boardEl.value?.setPointerCapture(event.pointerId);
  } catch {
    // Without capture, moves off the board end the aim instead; still usable.
  }
  aimCol.value = columnAt(event.clientX);
}

function onPointerMove(event: PointerEvent) {
  if (event.pointerType === 'mouse') {
    aimCol.value = columnAt(event.clientX);
  } else if (event.pointerId === aimingPointer) {
    aimCol.value = withinReach(event.clientY) ? columnAt(event.clientX) : null;
  }
}

function onPointerUp(event: PointerEvent) {
  if (event.pointerId !== aimingPointer) return;
  aimingPointer = null;
  touchEndedAt = performance.now();
  const col = aimCol.value;
  aimCol.value = null;
  if (col !== null && acceptsInput.value && isValidMove(game.value, col)) {
    selectedCol.value = col;
    playerMove(col);
  }
}

function onPointerCancel(event: PointerEvent) {
  if (event.pointerId !== aimingPointer) return;
  aimingPointer = null;
  touchEndedAt = performance.now();
  aimCol.value = null;
}

function onPointerLeave(event: PointerEvent) {
  if (event.pointerType === 'mouse') aimCol.value = null;
}

/** Mouse clicks, and screen readers' activation (which arrives as a click on a column). */
function onBoardClick(event: MouseEvent) {
  // A touch was already handled when it ended.
  if (performance.now() - touchEndedAt < 700) return;
  const target = (event.target as HTMLElement).closest<HTMLElement>('.column');
  const fromTarget = target ? columnElements().indexOf(target) : -1;
  // A real click in the board's padding goes to the nearest column, as the hover preview shows.
  const col = fromTarget >= 0 ? fromTarget : event.detail > 0 ? columnAt(event.clientX) : null;
  if (col === null) return;
  if (isValidMove(game.value, col)) selectedCol.value = col;
  playerMove(col);
}

// --- compact layout (phones, short screens) ---------------------------------------
//
// Everything fits one screen; the theme, players and colours move into a
// settings sheet. Matches the CSS breakpoint in styles.scss.

const compactQuery = window.matchMedia('(max-width: 759px), (max-height: 499px)');
const compact = ref(compactQuery.matches);
function onCompactChange(event: MediaQueryListEvent) {
  compact.value = event.matches;
  if (!event.matches) settingsOpen.value = false;
}
compactQuery.addEventListener('change', onCompactChange);
onBeforeUnmount(() => compactQuery.removeEventListener('change', onCompactChange));

// Fitting the compact layout to the screen. CSS viewport units can't be trusted
// for this on iPhone Safari: 100vh is the height with the toolbars hidden, and
// iOS 26's floating toolbar changed how 100dvh behaves. So the app's height is
// the measured layout viewport (--app-height), and when everything fits, the
// page itself can't scroll (html.compact-fits), so no extra space is reachable.
const appEl = useTemplateRef<HTMLElement>('appEl');

function updateFits() {
  const root = document.documentElement;
  const el = appEl.value;
  const fits = compact.value && !!el && el.scrollHeight <= root.clientHeight + 1;
  root.classList.toggle('compact-fits', fits);
}

function measureViewport() {
  const root = document.documentElement;
  root.style.setProperty('--app-height', `${root.clientHeight}px`);
  nextTick(updateFits);
}

let appResize: ResizeObserver | null = null;
onMounted(() => {
  measureViewport();
  window.addEventListener('resize', measureViewport);
  window.visualViewport?.addEventListener('resize', measureViewport);
  if (appEl.value && 'ResizeObserver' in window) {
    appResize = new ResizeObserver(updateFits);
    appResize.observe(appEl.value);
  }
});
onBeforeUnmount(() => {
  window.removeEventListener('resize', measureViewport);
  window.visualViewport?.removeEventListener('resize', measureViewport);
  appResize?.disconnect();
  document.documentElement.classList.remove('compact-fits');
});
watch(compact, () => nextTick(updateFits));

const settingsOpen = ref(false);
let settingsOpener: HTMLElement | null = null;

function openSettings(opener: HTMLElement) {
  settingsOpener = opener;
  settingsOpen.value = true;
}

function closeSettings() {
  settingsOpen.value = false;
  const opener = settingsOpener;
  settingsOpener = null;
  nextTick(() => opener?.focus());
}

/** The two player buttons at the top of the compact layout. */
const chips = computed(() => ([1, 2] as const).map((n) => {
  const type = n === 1 ? playerOneOption.value : playerTwoOption.value;
  const otherType = n === 1 ? playerTwoOption.value : playerOneOption.value;
  const level = Number(n === 1 ? playerOneLevel.value : playerTwoLevel.value);
  const active = player.value === n && !gameOver.value;
  let label = playerName(n);
  if (type === 'AI') label = `AI · Level ${level}`;
  else if (otherType === 'AI') label = 'You';
  let state = '';
  if (active) state = thinking.value ? 'thinking…' : 'to move';
  // Short enough to fit half a phone's width: "To move" on the active side, else
  // the player's name (or "Human" when the name is already the label).
  let sub = label === playerName(n) ? 'Human' : playerName(n);
  if (state) sub = state[0].toUpperCase() + state.slice(1);
  return { player: n, active, label, sub };
}));

/** What a screen reader says for a column: its pieces from the bottom up, then any marks. */
function columnLabel(colIndex: number): string {
  const cells = shownBoard.value[colIndex].slice().reverse();
  const pieces = cells.filter((cell) => cell !== 0).map((cell) => playerName(cell));
  const empty = cells.length - pieces.length;
  const parts = [`Column ${colIndex + 1}`];
  parts.push(pieces.length ? pieces.join(', ') : 'empty');
  if (pieces.length && empty) {
    parts.push(`${empty} empty`);
  } else if (!empty) {
    parts.push('full');
  }
  if (shownLast.value[0] === colIndex) {
    parts.push('last move');
  }
  if (hint.value === colIndex) {
    parts.push('hint');
  }
  if (currentStep.value?.better.includes(colIndex)) {
    parts.push('better move');
  } else if (currentStep.value?.played === colIndex) {
    parts.push('move played');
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
