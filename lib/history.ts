import { readActivity } from './game-cache';
import { supabase } from './supabase';
import { dateKey } from './store';

export type Period = 'Daily' | 'Weekly' | 'Monthly';
export type Counts = Record<string, number | undefined>;

// Local noon keeps calendar navigation independent of daylight saving changes.
export function shiftDay(day: Date, offset: number) {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() + offset, 12);
}

export function periodDays(day: Date, period: Period) {
  if (period === 'Daily') return [day];
  if (period === 'Weekly') {
    const monday = shiftDay(day, -((day.getDay() + 6) % 7));
    return Array.from({ length: 7 }, (_, i) => shiftDay(monday, i));
  }
  const last = new Date(day.getFullYear(), day.getMonth() + 1, 0);
  return Array.from({ length: last.getDate() }, (_, i) => shiftDay(last, i + 1 - last.getDate()));
}

type Activity = { local_date: string; steps: number; synced_at: string };

export async function loadHistory(userId: string, dates: Date[]) {
  const days = dates.map(date => dateKey(date));
  const [cache, remote] = await Promise.allSettled([
    readActivity(userId, days),
    supabase!.from('daily_activity').select('local_date, steps, synced_at')
      .eq('user_id', userId).gte('local_date', days[0]).lte('local_date', days[days.length - 1]),
  ]);
  const local = cache.status === 'fulfilled' ? cache.value : [];
  const cloud = remote.status === 'fulfilled' && !remote.value.error ? remote.value.data : null;
  const records = new Map<string, Activity>();
  for (const row of [...local, ...(cloud ?? [])]) {
    const previous = records.get(row.local_date);
    if (!previous || Date.parse(previous.synced_at) <= Date.parse(row.synced_at)) {
      records.set(row.local_date, row);
    }
  }
  const counts: Counts = {};
  for (const [day, record] of records) counts[day] = record.steps;
  return { counts, offline: !cloud, todayReadAt: records.get(dateKey())?.synced_at };
}
