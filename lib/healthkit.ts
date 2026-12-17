import { requestAuthorization, queryStatisticsForQuantity } from '@kingstinct/react-native-healthkit';

export async function connectHealth() {
  await requestAuthorization({ toRead: ['HKQuantityTypeIdentifierStepCount'] });
  return readTodaySteps();
}

export async function readTodaySteps() {
  const startDate = new Date(); startDate.setHours(0, 0, 0, 0);
  const result = await queryStatisticsForQuantity('HKQuantityTypeIdentifierStepCount', ['cumulativeSum'], { unit: 'count', filter: { date: { startDate, endDate: new Date() } } });
  return Math.max(0, Math.round(result.sumQuantity?.quantity ?? 0));
}
