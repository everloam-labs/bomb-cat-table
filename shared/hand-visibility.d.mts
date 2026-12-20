interface Game {
  alive(): number;
  s: {
    p: { alive: boolean; h: { type: string }[] }[];
    winner: number | null;
    phase: string;
  };
}
export function revealMode(game: Game, seat: number): 'duel' | 'winner' | undefined;
export function publicHand(game: Game, seat: number): string[] | undefined;
