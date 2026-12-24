/// <reference types="jest" />
import { renderHook } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { queryClient } from '@/lib/query';
import { useDisplayUpkeep } from './useDisplayUpkeep';

jest.mock('@/lib/query', () => ({ queryClient: { invalidateQueries: jest.fn() } }));
const mockRpc = jest.fn((_name: string) => Promise.resolve({}));
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (name: string) => mockRpc(name) } }));

const MIN = 60_000;

describe('useDisplayUpkeep', () => {
  const reload = jest.fn();
  const store = new Map<string, string>();
  const listeners = new Map<string, () => void>();
  let published = 'old';
  const os = Platform.OS;
  const g = globalThis as Record<string, unknown>;
  const saved = { window: g.window, sessionStorage: g.sessionStorage, fetch: g.fetch };

  beforeEach(() => {
    jest.useFakeTimers();
    reload.mockClear();
    mockRpc.mockClear();
    store.clear();
    published = 'old';
    process.env.EXPO_PUBLIC_BUILD_ID = 'old';
    Platform.OS = 'web';
    g.window = Object.assign(Object.create(globalThis), {
      location: { reload },
      addEventListener: (type: string, fn: () => void) => listeners.set(type, fn),
      removeEventListener: (type: string) => listeners.delete(type),
    });
    g.sessionStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) };
    g.fetch = jest.fn(async () => ({ ok: true, json: async () => ({ build: published }) }));
  });

  afterEach(() => {
    jest.useRealTimers();
    Platform.OS = os;
    Object.assign(g, saved);
  });

  it('reloads once for a new version, and only when untouched', async () => {
    const hook = await renderHook(() => useDisplayUpkeep());
    await jest.advanceTimersByTimeAsync(61 * MIN);
    expect(reload).not.toHaveBeenCalled();

    published = 'new';
    await jest.advanceTimersByTimeAsync(28 * MIN);
    listeners.get('pointerdown')?.();
    await jest.advanceTimersByTimeAsync(2 * MIN);
    expect(reload).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(30 * MIN);
    expect(reload).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(120 * MIN);
    expect(reload).toHaveBeenCalledTimes(1);
    await hook.unmount();
  });

  it('reports in every five minutes and re-checks its membership', async () => {
    const hook = await renderHook(() => useDisplayUpkeep());
    await jest.advanceTimersByTimeAsync(60 * MIN);
    expect(mockRpc.mock.calls.length).toBe(13);
    expect(queryClient.invalidateQueries).toHaveBeenCalledWith({ queryKey: ['memberships'] });
    await hook.unmount();
  });
});
