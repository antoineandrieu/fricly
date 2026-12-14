import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import type { DashboardSnapshot, SavingsSnapshot } from '@/types';

const TOKEN_KEY = 'fricly.token';

export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ??
  `http://${Platform.OS === 'android' ? '10.0.2.2' : 'localhost'}:3001`;

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function saveToken(token: string) {
  if (Platform.OS === 'web') {
    localStorage.setItem(TOKEN_KEY, token);
    return;
  }
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

export async function readToken() {
  if (Platform.OS === 'web') return localStorage.getItem(TOKEN_KEY);
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function clearToken() {
  if (Platform.OS === 'web') {
    localStorage.removeItem(TOKEN_KEY);
    return;
  }
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}

async function request<T>(path: string, options: RequestInit = {}, householdId?: string): Promise<T> {
  const token = await readToken();
  const headers = new Headers(options.headers);
  headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (householdId) headers.set('X-Household-Id', householdId);

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, { ...options, headers });
  } catch {
    throw new ApiError('Fricly ne répond pas. Réessayez dans un moment.', 0);
  }

  if (!response.ok) {
    const body = await response.json().catch(() => ({ message: 'La requête a échoué.' }));
    const message = typeof body.message === 'string' ? body.message : 'La requête a échoué.';
    throw new ApiError(message, response.status);
  }
  return response.json() as Promise<T>;
}

export async function login(email: string, password: string) {
  const result = await request<{ user: { name: string }; token: string }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  await saveToken(result.token);
  return result.user;
}

export function getHouseholds() {
  return request<Array<{ id: string; name: string }>>('/households');
}

export function getDashboard(month: string, householdId: string) {
  return request<DashboardSnapshot>(`/insights/dashboard?month=${encodeURIComponent(month)}`, {}, householdId);
}

export function getSavings(householdId: string) {
  return request<SavingsSnapshot>('/savings', {}, householdId);
}

export function saveSavingsGoal(householdId: string, goal: { name: string; targetAmount: number }) {
  return request<SavingsSnapshot['goal']>('/savings', { method: 'PUT', body: JSON.stringify(goal) }, householdId);
}
