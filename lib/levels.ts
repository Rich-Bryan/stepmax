import type { GameState } from './store';

export const levelBonus = 25;
export const milestones = [
  { level: 2, title: 'Ruby collar' },
  { level: 5, title: 'First evolution · Leaf Scout' },
  { level: 10, title: 'Moonlit Grove playground' },
  { level: 15, title: 'Flip and dance tricks' },
  { level: 20, title: 'Second evolution · Sky Guardian' },
  { level: 30, title: 'Rare Aurora coat' },
];

export function levelFor(xp: number) {
  return 1 + Math.floor(xp / 200);
}

export function awardLevels(state: GameState): GameState {
  const level = levelFor(state.xp);
  const gained = level - (state.rewardedLevel ?? 1);
  if (gained <= 0) return state;
  return {
    ...state,
    celebratedLevel: state.celebratedLevel ?? 1,
    rewardedLevel: level,
    coins: state.coins + gained * levelBonus,
  };
}
