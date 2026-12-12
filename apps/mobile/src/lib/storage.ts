import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const TOKEN_KEY = 'ka_book_session_token';
let memoryToken: string | null = null;

export async function getSessionToken(): Promise<string | null> {
  if (memoryToken) return memoryToken;
  if (Platform.OS === 'web') {
    const v =
      typeof window !== 'undefined' ? window.localStorage.getItem(TOKEN_KEY) : null;
    memoryToken = v;
    return v;
  }
  const v = await SecureStore.getItemAsync(TOKEN_KEY);
  memoryToken = v;
  return v;
}

export async function setSessionToken(token: string): Promise<void> {
  memoryToken = token;
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(TOKEN_KEY, token);
    }
    return;
  }
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

export async function clearSessionToken(): Promise<void> {
  memoryToken = null;
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(TOKEN_KEY);
    }
    return;
  }
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}
