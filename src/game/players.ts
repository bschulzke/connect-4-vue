// Names used in the UI and in screen-reader announcements.
// (Colour names live with the themes' palettes, in src/theme.ts.)

export function playerName(player: number): string {
  return player === 1 ? 'Player One' : 'Player Two';
}
