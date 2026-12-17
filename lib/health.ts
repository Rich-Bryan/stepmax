import { Platform } from 'react-native';

export async function readTodaySteps(): Promise<number> {
  if (Platform.OS === 'ios') return (await import('./healthkit')).readTodaySteps();
  if (Platform.OS === 'android') return (await import('./healthconnect')).readTodaySteps();
  throw new Error('Step tracking is available in the iOS and Android app builds.');
}

export async function connectHealth(): Promise<number> {
  if (Platform.OS === 'ios') return (await import('./healthkit')).connectHealth();
  if (Platform.OS === 'android') return (await import('./healthconnect')).connectHealth();
  throw new Error('Connect Apple Health or Health Connect from an iOS or Android device.');
}
