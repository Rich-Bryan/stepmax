import { Platform } from 'react-native';
import { isRunningInExpoGo } from 'expo';

const expoGo = isRunningInExpoGo();
export const stepSource = Platform.OS === 'ios'
  ? (expoGo ? 'iPhone pedometer' : 'Apple Health')
  : 'Health Connect';

async function getProvider() {
  if (expoGo) {
    if (Platform.OS === 'ios') return import('./pedometer');
    throw new Error('Health Connect requires the StepMaxing Android development build.');
  }
  if (Platform.OS === 'ios') return import('./healthkit');
  if (Platform.OS === 'android') return import('./healthconnect');
  throw new Error('Open StepMaxing on your phone to connect step tracking.');
}

export async function readTodaySteps(): Promise<number> {
  return (await getProvider()).readTodaySteps();
}

export async function connectHealth(): Promise<number> {
  return (await getProvider()).connectHealth();
}
