import { aggregateRecord, initialize, requestPermission } from 'react-native-health-connect';

export async function connectHealth() {
  const ready = await initialize();
  if (!ready) throw new Error('Health Connect is unavailable. Install or update Health Connect, then try again.');
  const granted = await requestPermission([{ accessType: 'read', recordType: 'Steps' }]);
  if (!granted.some(p => p.accessType === 'read' && p.recordType === 'Steps')) throw new Error('Step access was not granted. You can allow it later in Health Connect settings.');
  return readTodaySteps();
}

export async function readTodaySteps() {
  const ready = await initialize();
  if (!ready) throw new Error('Health Connect is unavailable on this device.');
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const result = await aggregateRecord({ recordType: 'Steps', timeRangeFilter: { operator: 'between', startTime: start.toISOString(), endTime: new Date().toISOString() } });
  return Math.max(0, Math.round(result.COUNT_TOTAL ?? 0));
}
