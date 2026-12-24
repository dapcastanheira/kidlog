/// <reference types="jest" />
// Runs the real Supabase client against a fake server, because the bug this
// guards against lives in how the client reports channels we removed ourselves.
import { createClient } from '@supabase/supabase-js';
import { act, renderHook } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { queryClient } from './query';
import { useConnection, useFamilyRealtime } from './realtime';

const mockServer: { sockets: FakeSocket[]; joins: number; joined: Set<string> } = {
  sockets: [],
  joins: 0,
  joined: new Set(),
};

type Frame = [string | null, string | null, string, string, Record<string, unknown>];

class FakeSocket {
  readyState = 0;
  binaryType = 'arraybuffer';
  onopen: (() => void) | null = null;
  onclose: ((e: { code: number }) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;

  constructor() {
    mockServer.sockets.push(this);
    setTimeout(() => {
      this.readyState = 1;
      this.onopen?.();
    }, 20);
  }

  send(raw: string) {
    const [joinRef, ref, topic, event, payload] = JSON.parse(raw) as Frame;
    let response = {};
    if (event === 'phx_join') {
      mockServer.joins += 1;
      mockServer.joined.add(topic);
      const { config } = payload as { config: { postgres_changes: object[] } };
      response = { postgres_changes: config.postgres_changes.map((c, id) => ({ id, ...c })) };
    }
    if (event === 'phx_leave') mockServer.joined.delete(topic);
    this.receive([joinRef, ref, topic, 'phx_reply', { status: 'ok', response }]);
  }

  receive(frame: Frame) {
    setTimeout(() => this.onmessage?.({ data: JSON.stringify(frame) }), 20);
  }

  close() {
    this.drop(1000);
  }

  drop(code = 1006) {
    if (this.readyState === 3) return;
    this.readyState = 3;
    mockServer.joined.clear();
    setTimeout(() => this.onclose?.({ code }), 0);
  }
}

jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: { addEventListener: () => () => undefined },
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn() },
}));
jest.mock('./supabase', () => ({ supabase: {} }));

const wait = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));

describe('useFamilyRealtime', () => {
  let refetches: jest.SpyInstance;

  beforeEach(() => {
    jest.useFakeTimers();
    mockServer.sockets = [];
    mockServer.joins = 0;
    mockServer.joined.clear();
    const client = createClient('http://localhost', 'key', {
      auth: { persistSession: false, autoRefreshToken: false },
      realtime: { transport: FakeSocket as never },
    });
    const { supabase } = jest.requireMock('./supabase');
    supabase.channel = client.channel.bind(client);
    supabase.removeChannel = client.removeChannel.bind(client);
    refetches = jest.spyOn(queryClient, 'invalidateQueries').mockResolvedValue();
  });

  afterEach(() => {
    refetches.mockRestore();
    jest.useRealTimers();
  });

  it('settles on one connection after the line drops', async () => {
    const hook = await renderHook(() => useFamilyRealtime('fam'));
    await wait(5_000);
    expect(mockServer.joins).toBe(1);

    mockServer.sockets.at(-1)?.drop();
    await wait(30_000);
    expect(useConnection.getState().realtime).toBe('live');
    const { joins } = mockServer;
    const { length } = refetches.mock.calls;
    expect(joins).toBeLessThanOrEqual(4);
    expect(mockServer.joined.size).toBe(1);

    await wait(10 * 60_000);
    expect(mockServer.joins).toBe(joins);
    expect(refetches.mock.calls.length).toBe(length);
    await hook.unmount();
  });

  it('disconnects while out of view and catches up on return', async () => {
    const hook = await renderHook(() => useFamilyRealtime('fam'));
    // jest-expo already mocks AppState; this is the listener the hook added.
    const change = jest.mocked(AppState.addEventListener).mock.lastCall?.[1] as (state: string) => void;
    await wait(5_000);

    // A quick look elsewhere keeps the connection.
    change('background');
    await wait(60_000);
    change('active');
    await wait(10 * 60_000);
    expect(mockServer.joins).toBe(1);

    change('background');
    await wait(60 * 60_000);
    expect(mockServer.joined.size).toBe(0);
    expect(mockServer.joins).toBe(1);

    refetches.mockClear();
    change('active');
    await wait(5_000);
    expect(useConnection.getState().realtime).toBe('live');
    expect(mockServer.joins).toBe(2);
    expect(refetches).toHaveBeenCalled();
    await hook.unmount();
  });

  it('slows down when connections keep dropping', async () => {
    const hook = await renderHook(() => useFamilyRealtime('fam'));
    for (let s = 0; s < 600; s += 2) {
      await wait(2_000);
      if (mockServer.joined.size > 0) mockServer.sockets.at(-1)?.drop();
    }
    expect(mockServer.joins).toBeLessThan(60);
    await hook.unmount();
  });
});
