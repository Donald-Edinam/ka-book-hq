import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const TOKEN_KEY = 'ka_book_session_token';
const PIN_KEY = 'ka_book_owner_pin';
const LAST_ACTIVE_KEY = 'ka_book_last_active_at';

let memoryToken: string | null = null;

async function readSecureItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    return typeof window !== 'undefined' ? window.localStorage.getItem(key) : null;
  }
  return SecureStore.getItemAsync(key);
}

async function writeSecureItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') window.localStorage.setItem(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function deleteSecureItem(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') window.localStorage.removeItem(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export async function getSessionToken(): Promise<string | null> {
  if (memoryToken) return memoryToken;
  const v = await readSecureItem(TOKEN_KEY);
  memoryToken = v;
  return v;
}

export async function setSessionToken(token: string): Promise<void> {
  memoryToken = token;
  await writeSecureItem(TOKEN_KEY, token);
}

export async function clearSessionToken(): Promise<void> {
  memoryToken = null;
  await deleteSecureItem(TOKEN_KEY);
}

export async function getOwnerPin(): Promise<string | null> {
  return readSecureItem(PIN_KEY);
}

export async function setOwnerPin(pin: string): Promise<void> {
  await writeSecureItem(PIN_KEY, pin);
}

export async function clearOwnerPin(): Promise<void> {
  await deleteSecureItem(PIN_KEY);
}

export async function touchLastActiveAt(): Promise<void> {
  await writeSecureItem(LAST_ACTIVE_KEY, String(Date.now()));
}

export async function isPinLockExpired(ttlMs = 15 * 60 * 1000): Promise<boolean> {
  const pin = await getOwnerPin();
  if (!pin) return false;
  const raw = await readSecureItem(LAST_ACTIVE_KEY);
  if (!raw) return true;
  const last = Number(raw);
  return !Number.isFinite(last) || Date.now() - last > ttlMs;
}
