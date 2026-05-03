import AsyncStorage from '@react-native-async-storage/async-storage';

import { Roles, type UserRole } from '../shared/enums';

export type PrelaunchRole = typeof Roles.TALENT | typeof Roles.PRODUCER;

const PRELAUNCH_ROLE_KEY = 'ecc.prelaunch.role';

export async function getPrelaunchRole(): Promise<PrelaunchRole | null> {
  const raw = await AsyncStorage.getItem(PRELAUNCH_ROLE_KEY);
  if (raw === Roles.TALENT || raw === Roles.PRODUCER) return raw;
  return null;
}

export async function setPrelaunchRole(role: PrelaunchRole | UserRole): Promise<void> {
  if (role !== Roles.TALENT && role !== Roles.PRODUCER) return;
  await AsyncStorage.setItem(PRELAUNCH_ROLE_KEY, role);
}

export async function clearPrelaunchRole(): Promise<void> {
  await AsyncStorage.removeItem(PRELAUNCH_ROLE_KEY);
}
