// Runs every minute (pg_cron → pg_net). Plans due reminders, queues them, then
// sends everything due through the Expo push service.
//
// Secrets: DISPATCH_SECRET (must match Vault's dispatch_secret),
// optional EXPO_ACCESS_TOKEN (if "enhanced push security" is on in Expo),
// optional EXPO_PUSH_URL (tests point this at a mock).
import { createClient } from '@supabase/supabase-js';
import {
  planReminders,
  quietUntil,
  type ReminderCandidates,
} from '../../../packages/shared/src/reminders.ts';

const EXPO_PUSH_URL = Deno.env.get('EXPO_PUSH_URL') ?? 'https://exp.host/--/api/v2/push/send';
const BATCH = 100;

interface Claimed {
  id: string;
  user_id: string;
  title: string;
  body: string | null;
  data: Record<string, unknown>;
  attempts: number;
  tokens: string[];
  quiet_hours_start: string | null;
  quiet_hours_end: string | null;
  timezone: string;
}

interface Result {
  id: string;
  status: 'sent' | 'retry' | 'deferred';
  error?: string;
  until?: string;
}

interface ExpoTicket {
  status: 'ok' | 'error';
  id?: string;
  message?: string;
  details?: { error?: string };
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

async function sendBatch(
  messages: { to: string; notificationId: string; payload: Record<string, unknown> }[],
): Promise<(ExpoTicket | null)[]> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  const token = Deno.env.get('EXPO_ACCESS_TOKEN');
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    const res = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify(messages.map((m) => ({ to: m.to, ...m.payload }))),
    });
    if (!res.ok) {
      console.error('Expo push HTTP', res.status, await res.text());
      return messages.map(() => null);
    }
    const body = (await res.json()) as { data?: ExpoTicket[] };
    return messages.map((_, i) => body.data?.[i] ?? null);
  } catch (err) {
    console.error('Expo push failed', err);
    return messages.map(() => null);
  }
}

Deno.serve(async (req) => {
  const secret = Deno.env.get('DISPATCH_SECRET');
  const given = req.headers.get('x-dispatch-secret') ?? '';
  if (!secret || !safeEqual(given, secret)) return json({ error: 'unauthorized' }, 401);

  const url = Deno.env.get('SUPABASE_URL')!;
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SECRET_KEY')!;
  const db = createClient(url, key, { auth: { persistSession: false } });
  const now = new Date();

  // 1. Plan and queue reminders.
  const { data: candidates, error: candErr } = await db.rpc('dispatch_candidates', { p_now: now.toISOString() });
  if (candErr) return json({ error: candErr.message }, 500);
  const drafts = planReminders(candidates as ReminderCandidates, now);
  for (let i = 0; i < drafts.length; i += 500) {
    const { error } = await db
      .from('notifications')
      .upsert(drafts.slice(i, i + 500), { onConflict: 'dedupe_key', ignoreDuplicates: true });
    if (error) return json({ error: error.message }, 500);
  }

  // 2. Claim and send everything due.
  const { data: claimedRows, error: claimErr } = await db.rpc('claim_due_notifications', { p_limit: 500 });
  if (claimErr) return json({ error: claimErr.message }, 500);
  const claimed = (claimedRows ?? []) as Claimed[];

  const results = new Map<string, Result>();
  const outgoing: { to: string; notificationId: string; payload: Record<string, unknown> }[] = [];

  for (const n of claimed) {
    const quiet = quietUntil(now, n.quiet_hours_start, n.quiet_hours_end, n.timezone);
    if (quiet) {
      results.set(n.id, { id: n.id, status: 'deferred', until: quiet.toISOString() });
      continue;
    }
    if (n.tokens.length === 0) {
      // Still shows in the in-app inbox; nothing to push to.
      results.set(n.id, { id: n.id, status: 'sent', error: 'no_device' });
      continue;
    }
    for (const to of n.tokens) {
      outgoing.push({
        to,
        notificationId: n.id,
        payload: {
          title: n.title,
          ...(n.body ? { body: n.body } : {}),
          data: { ...n.data, notification_id: n.id },
          sound: 'default',
          channelId: 'reminders',
          priority: 'high',
        },
      });
    }
  }

  const deadTokens: string[] = [];
  const perNotification = new Map<string, { ok: number; errors: string[]; dead: number; total: number }>();
  for (let i = 0; i < outgoing.length; i += BATCH) {
    const batch = outgoing.slice(i, i + BATCH);
    const tickets = await sendBatch(batch);
    batch.forEach((m, j) => {
      const t = tickets[j];
      const agg = perNotification.get(m.notificationId) ?? { ok: 0, errors: [], dead: 0, total: 0 };
      agg.total++;
      if (t?.status === 'ok') agg.ok++;
      else if (t?.details?.error === 'DeviceNotRegistered') {
        agg.dead++;
        deadTokens.push(m.to);
      } else agg.errors.push(t?.details?.error ?? t?.message ?? 'network');
      perNotification.set(m.notificationId, agg);
    });
  }
  for (const [id, agg] of perNotification) {
    if (agg.ok > 0 || agg.dead === agg.total) {
      results.set(id, { id, status: 'sent', ...(agg.ok === 0 ? { error: 'no_device' } : {}) });
    } else {
      results.set(id, { id, status: 'retry', error: agg.errors.join(', ').slice(0, 500) });
    }
  }

  if (results.size > 0 || deadTokens.length > 0) {
    const { error } = await db.rpc('complete_notifications', {
      p_results: [...results.values()],
      p_dead_tokens: deadTokens,
    });
    if (error) return json({ error: error.message }, 500);
  }

  const counts = { planned: drafts.length, claimed: claimed.length, pushed: outgoing.length, sent: 0, retry: 0, deferred: 0 };
  for (const r of results.values()) counts[r.status]++;
  return json(counts);
});
