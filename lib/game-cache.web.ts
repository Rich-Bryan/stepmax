const prefix = 'stepmaxing:';

export async function readGame(userId: string) {
  return localStorage.getItem(prefix + userId + ':game');
}

export async function writeGame(userId: string, value: string) {
  localStorage.setItem(prefix + userId + ':game', value);
}

export async function writeActivity(userId: string, day: string, steps: number, syncedAt: string) {
  localStorage.setItem(prefix + userId + ':activity:' + day, JSON.stringify({ steps, syncedAt }));
}

export async function readActivity(userId: string, days: string[]) {
  return days.flatMap(day => {
    const raw = localStorage.getItem(prefix + userId + ':activity:' + day);
    if (!raw) return [];
    const { steps, syncedAt } = JSON.parse(raw);
    return [{ local_date: day, steps, synced_at: syncedAt }];
  });
}

export async function isHealthConnected(userId: string) {
  return localStorage.getItem(prefix + userId + ':health') === 'true';
}

export async function setHealthConnected(userId: string, connected: boolean) {
  localStorage.setItem(prefix + userId + ':health', String(connected));
}
