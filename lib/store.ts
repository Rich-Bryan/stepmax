import * as SQLite from 'expo-sqlite';
import { supabase } from './supabase';

export type GameState = { steps: number; goal: number; xp: number; coins: number; streak: number; petName: string; claimedDate: string | null; bow: boolean; lastStepDate?: string; stepBlocks?: number };
export const freshState: GameState = { steps: 0, goal: 8000, xp: 0, coins: 0, streak: 0, petName: 'Pip', claimedDate: null, bow: false, lastStepDate: undefined, stepBlocks: 0 };
const db = SQLite.openDatabaseAsync('stepmaxing.db').then(async d => {
  await d.execAsync('CREATE TABLE IF NOT EXISTS game_state (user_id TEXT PRIMARY KEY, value TEXT NOT NULL); CREATE TABLE IF NOT EXISTS daily_activity (user_id TEXT NOT NULL, local_date TEXT NOT NULL, steps INTEGER NOT NULL, synced_at TEXT NOT NULL, PRIMARY KEY(user_id, local_date)); CREATE TABLE IF NOT EXISTS health_connection (user_id TEXT PRIMARY KEY, connected INTEGER NOT NULL DEFAULT 0);'); return d;
});
export const dateKey = (d = new Date()) => `${d.getFullYear()}-${`${d.getMonth()+1}`.padStart(2,'0')}-${`${d.getDate()}`.padStart(2,'0')}`;
export async function isHealthConnected(userId: string) {
  const database = await db;
  const row = await database.getFirstAsync<{connected:number}>('SELECT connected FROM health_connection WHERE user_id = ?', userId);
  return row?.connected === 1;
}
export async function setHealthConnected(userId: string, connected: boolean) {
  const database = await db;
  await database.runAsync('INSERT OR REPLACE INTO health_connection(user_id,connected) VALUES(?,?)', userId, connected ? 1 : 0);
}
export async function loadState(userId: string): Promise<GameState> {
  const database = await db; const row = await database.getFirstAsync<{value:string}>('SELECT value FROM game_state WHERE user_id = ?', userId);
  const local = row ? { ...freshState, ...JSON.parse(row.value) } as GameState : null;
  const { data, error } = await supabase!.from('game_state').select('state').eq('user_id', userId).maybeSingle();
  if (error && local) return local;
  if (error) throw error;
  const state = { ...freshState, ...(data?.state ?? local ?? {}) } as GameState;
  await database.runAsync('INSERT OR REPLACE INTO game_state(user_id,value) VALUES(?,?)', userId, JSON.stringify(state)); return state;
}
export async function saveState(userId: string, state: GameState) {
  const database = await db; const today = dateKey(); const now = new Date().toISOString();
  await database.runAsync('INSERT OR REPLACE INTO game_state(user_id,value) VALUES(?,?)', userId, JSON.stringify(state));
  await database.runAsync('INSERT OR REPLACE INTO daily_activity(user_id,local_date,steps,synced_at) VALUES(?,?,?,?)', userId, today, state.steps, now);
  const displayName = (await supabase!.auth.getUser()).data.user?.email?.split('@')[0] ?? 'Walker';
  const p = await supabase!.from('profiles').upsert({ user_id: userId, display_name: displayName }); if (p.error) throw p.error;
  const g = await supabase!.from('game_state').upsert({ user_id: userId, state, updated_at: now }); if (g.error) throw g.error;
  const a = await supabase!.from('daily_activity').upsert({ user_id: userId, local_date: today, steps: state.steps, source: 'health_provider', synced_at: now }); if (a.error) throw a.error;
}
