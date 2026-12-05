// Names used in the UI and in screen-reader announcements.

export function playerName(player: number): string {
  return player === 1 ? 'Player One' : 'Player Two';
}

const colorNames: Record<string, string> = {
  'rgb(255, 45, 45)': 'Red',
  'rgb(255, 255, 121)': 'Yellow',
  '#E6E6FA': 'Lavender',
  '#f88379': 'Coral',
  '#9FE2BF': 'Seafoam',
  '#89cff0': 'Baby blue',
};

export function colorName(color: string): string {
  return colorNames[color] ?? color;
}
