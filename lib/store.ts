import { readGame, writeGame, writeActivity } from './game-cache';
export { isHealthConnected, setHealthConnected } from './game-cache';
import { supabase } from './supabase';
import { awardLevels } from './levels';
import { petIds, type PetId, type PetProgress } from './pets';

export const DAILY_GOAL = 6_000;
export const STRETCH_GOAL = 10_000;

export type GameState = {
  steps: number;
  goal: number;
  xp: number;
  coins: number;
  rewardedLevel: number;
  celebratedLevel: number;
  moonlit?: boolean;
  aurora?: boolean;
  streak: number;
  lastGoalDate?: string;
  activePet: PetId;
  companions: Partial<Record<PetId, PetProgress>>;
  claimedDate: string | null;
  bow: boolean;
  lastStepDate?: string;
  stepReadAt?: string;
  stepBlocks?: number;
};

export const freshState: GameState = {
  steps: 0, goal: DAILY_GOAL, xp: 0, coins: 0, streak: 0,
  rewardedLevel: 1, celebratedLevel: 1,
  activePet: 'fox', companions: {}, claimedDate: null, bow: false, stepBlocks: 0,
};

function restoreState(saved: Partial<GameState> & { petName?: string }): GameState {
  const { petName, ...state } = saved;
  // Credit today's walk if the old target was higher and hadn't been reached.
  const oldGoal = state.goal ?? DAILY_GOAL;
  const bestToday = Math.max(state.steps ?? 0, (state.stepBlocks ?? 0) * 1000);
  const creditToday = state.lastStepDate === dateKey() && bestToday >= DAILY_GOAL && bestToday < oldGoal;
  return awardLevels({
    ...freshState,
    ...state,
    goal: DAILY_GOAL,
    streak: (state.streak ?? 0) + (creditToday ? 1 : 0),
    lastGoalDate: bestToday >= Math.min(oldGoal, DAILY_GOAL) ? state.lastStepDate : state.lastGoalDate,
    activePet: state.activePet && petIds.includes(state.activePet) ? state.activePet : 'fox',
    companions: state.companions ?? (petName ? { fox: { name: petName } } : {}),
  });
}
export const dateKey = (d = new Date()) => `${d.getFullYear()}-${`${d.getMonth()+1}`.padStart(2,'0')}-${`${d.getDate()}`.padStart(2,'0')}`;
export async function loadState(userId: string): Promise<GameState | null> {
  const cached = await readGame(userId);
  const local = cached ? restoreState(JSON.parse(cached)) : null;
  const { data, error } = await supabase!.from('game_state').select('state').eq('user_id', userId).maybeSingle();
  if (error && local) return local;
  if (error) throw error;
  if (!data && !local) return null;
  const state = restoreState(data?.state ?? local ?? {});
  await writeGame(userId, JSON.stringify(state)); return state;
}

export async function chooseFirstPet(userId: string, id: PetId): Promise<GameState> {
  const state: GameState = {
    ...freshState,
    activePet: id,
    companions: { [id]: { catches: 0 } },
    lastStepDate: dateKey(),
  };
  // Concurrent sign-ins and retries must keep the first confirmed choice.
  const { error } = await supabase!.from('game_state').upsert(
    { user_id: userId, state },
    { onConflict: 'user_id', ignoreDuplicates: true },
  );
  if (error) throw error;
  const saved = await loadState(userId);
  if (!saved) throw new Error('Could not confirm your buddy. Please try again.');
  return saved;
}
export async function saveState(userId: string, state: GameState) {
  const now = new Date().toISOString();
  await writeGame(userId, JSON.stringify(state));
  const displayName = (await supabase!.auth.getUser()).data.user?.email?.split('@')[0] ?? 'Walker';
  const p = await supabase!.from('profiles').upsert({ user_id: userId, display_name: displayName }); if (p.error) throw p.error;
  const g = await supabase!.from('game_state').upsert({ user_id: userId, state, updated_at: now }); if (g.error) throw g.error;
}

export async function saveActivity(userId: string, day: string, steps: number, readAt: string) {
  await writeActivity(userId, day, steps, readAt);
  const { error } = await supabase!.from('daily_activity').upsert({
    user_id: userId, local_date: day, steps, source: 'health_provider', synced_at: readAt,
  });
  if (error) throw error;
}
