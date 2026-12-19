import * as SQLite from 'expo-sqlite';

const db = SQLite.openDatabaseAsync('stepmaxing.db').then(async d => {
  await d.execAsync('CREATE TABLE IF NOT EXISTS game_state (user_id TEXT PRIMARY KEY, value TEXT NOT NULL); CREATE TABLE IF NOT EXISTS daily_activity (user_id TEXT NOT NULL, local_date TEXT NOT NULL, steps INTEGER NOT NULL, synced_at TEXT NOT NULL, PRIMARY KEY(user_id, local_date)); CREATE TABLE IF NOT EXISTS health_connection (user_id TEXT PRIMARY KEY, connected INTEGER NOT NULL DEFAULT 0);'); return d;
});

export async function isHealthConnected(userId: string) {
  const database = await db;
  const row = await database.getFirstAsync<{connected:number}>('SELECT connected FROM health_connection WHERE user_id = ?', userId);
  return row?.connected === 1;
}
export async function setHealthConnected(userId: string, connected: boolean) {
  const database = await db;
  await database.runAsync('INSERT OR REPLACE INTO health_connection(user_id,connected) VALUES(?,?)', userId, connected ? 1 : 0);
}

export async function readGame(userId: string) {
  const database = await db;
  const row = await database.getFirstAsync<{ value: string }>(
    'SELECT value FROM game_state WHERE user_id = ?', userId
  );
  return row?.value ?? null;
}

export async function writeGame(userId: string, value: string) {
  const database = await db;
  await database.runAsync('INSERT OR REPLACE INTO game_state(user_id,value) VALUES(?,?)', userId, value);
}

export async function writeActivity(userId: string, day: string, steps: number, syncedAt: string) {
  const database = await db;
  await database.runAsync(
    'INSERT OR REPLACE INTO daily_activity(user_id,local_date,steps,synced_at) VALUES(?,?,?,?)',
    userId, day, steps, syncedAt
  );
}

export async function readActivity(userId: string, days: string[]) {
  const database = await db;
  return database.getAllAsync<{ local_date: string; steps: number; synced_at: string }>(
    'SELECT local_date, steps, synced_at FROM daily_activity WHERE user_id = ? AND local_date BETWEEN ? AND ?',
    userId, days[0], days[days.length - 1]
  );
}
