import { Pedometer } from 'expo-sensors';

async function readSteps(requestPermission: boolean) {
  if (!(await Pedometer.isAvailableAsync())) {
    throw new Error('Step counting is unavailable on this device.');
  }
  const permission = requestPermission
    ? await Pedometer.requestPermissionsAsync()
    : await Pedometer.getPermissionsAsync();
  if (!permission.granted) {
    throw new Error('Allow Motion & Fitness for Expo Go in iPhone Settings to count steps.');
  }
  const now = new Date();
  const midnight = new Date(now);
  midnight.setHours(0, 0, 0, 0);
  const { steps } = await Pedometer.getStepCountAsync(midnight, now);
  return steps;
}

export function connectHealth() {
  return readSteps(true);
}

export function readTodaySteps() {
  return readSteps(false);
}
