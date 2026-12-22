// Runs every minute (pg_cron → pg_net). Plans due reminders, queues them, then
// sends everything due: phones through the Expo push service, browsers through
// web push.
//
// The caller's secret and the web push keys live in Vault (dispatch_config).
// Env: optional DISPATCH_SECRET (overrides Vault's dispatch_secret),
// optional EXPO_ACCESS_TOKEN (if "enhanced push security" is on in Expo),
// optional EXPO_PUSH_URL (tests point this at a mock).
import { createClient } from '@supabase/supabase-js';
import {
  planReminders,
  quietUntil,
  type ReminderCandidates,
} from '../../../packages/shared/src/reminders.ts';
import { generateVapidKeys, sendWebPush, type VapidKeys, type WebSubscription } from './web-push.ts';

const EXPO_PUSH_URL = Deno.env.get('EXPO_PUSH_URL') ?? 'https://exp.host/--/api/v2/push/send';
const BATCH = 100;
const WEB_CONCURRENCY = 20;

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
  const given = req.headers.get('x-dispatch-secret') ?? '';
  if (!given) return json({ error: 'unauthorized' }, 401);

  const url = Deno.env.get('SUPABASE_URL')!;
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SECRET_KEY')!;
  const db = createClient(url, key, { auth: { persistSession: false } });
  const now = new Date();

  const { data: config, error: configErr } = await db.rpc('dispatch_config');
  if (configErr) return json({ error: configErr.message }, 500);
  const secret = Deno.env.get('DISPATCH_SECRET') ?? (config.dispatch_secret as string | null);
  if (!secret || !safeEqual(given, secret)) return json({ error: 'unauthorized' }, 401);

  let vapid = config.vapid as VapidKeys | null;
  if (!vapid) {
    const fresh = generateVapidKeys();
    const { data, error } = await db.rpc('init_web_push_vapid', {
      p_public_key: fresh.publicKey,
      p_private_key: fresh.privateKey,
    });
    if (error) return json({ error: error.message }, 500);
    vapid = data as VapidKeys;
  }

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

  const browsers = new Map<string, WebSubscription[]>();
  if (claimed.length > 0) {
    const { data: subs, error: subsErr } = await db
      .from('web_push_subscriptions')
      .select('user_id, endpoint, p256dh, auth')
      .in('user_id', [...new Set(claimed.map((n) => n.user_id))]);
    // Claims expire after two minutes, so a failed run is retried.
    if (subsErr) return json({ error: subsErr.message }, 500);
    for (const s of (subs ?? []) as WebSubscription[]) {
      browsers.set(s.user_id, [...(browsers.get(s.user_id) ?? []), s]);
    }
  }

  const results = new Map<string, Result>();
  const outgoing: { to: string; notificationId: string; payload: Record<string, unknown> }[] = [];
  const outgoingWeb: { sub: WebSubscription; notificationId: string; payload: Record<string, unknown> }[] = [];

  for (const n of claimed) {
    // "Send a test" is answered right away, even at night.
    const quiet = n.data.test === true ? null : quietUntil(now, n.quiet_hours_start, n.quiet_hours_end, n.timezone);
    if (quiet) {
      results.set(n.id, { id: n.id, status: 'deferred', until: quiet.toISOString() });
      continue;
    }
    const subs = browsers.get(n.user_id) ?? [];
    if (n.tokens.length === 0 && subs.length === 0) {
      // Still shows in the in-app inbox; nothing to push to.
      results.set(n.id, { id: n.id, status: 'sent', error: 'no_device' });
      continue;
    }
    for (const sub of subs) {
      outgoingWeb.push({
        sub,
        notificationId: n.id,
        payload: { id: n.id, title: n.title, body: n.body ?? '', url: n.data.url ?? '/' },
      });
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
  const tally = (id: string) => {
    const agg = perNotification.get(id) ?? { ok: 0, errors: [], dead: 0, total: 0 };
    agg.total++;
    perNotification.set(id, agg);
    return agg;
  };
  for (let i = 0; i < outgoing.length; i += BATCH) {
    const batch = outgoing.slice(i, i + BATCH);
    const tickets = await sendBatch(batch);
    batch.forEach((m, j) => {
      const t = tickets[j];
      const agg = tally(m.notificationId);
      if (t?.status === 'ok') agg.ok++;
      else if (t?.details?.error === 'DeviceNotRegistered') {
        agg.dead++;
        deadTokens.push(m.to);
      } else agg.errors.push(t?.details?.error ?? t?.message ?? 'network');
    });
  }

  const deadEndpoints: string[] = [];
  for (let i = 0; i < outgoingWeb.length; i += WEB_CONCURRENCY) {
    const batch = outgoingWeb.slice(i, i + WEB_CONCURRENCY);
    const outcomes = await Promise.all(batch.map((m) => sendWebPush(m.sub, m.payload, vapid)));
    batch.forEach((m, j) => {
      const o = outcomes[j];
      const agg = tally(m.notificationId);
      if (o.ok) agg.ok++;
      else if (o.dead) {
        agg.dead++;
        deadEndpoints.push(m.sub.endpoint);
      } else agg.errors.push(o.error);
    });
  }
  if (deadEndpoints.length > 0) {
    const { error } = await db.from('web_push_subscriptions').delete().in('endpoint', deadEndpoints);
    if (error) console.error('Could not remove dead web subscriptions', error.message);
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

  const counts = { planned: drafts.length, claimed: claimed.length, pushed: outgoing.length + outgoingWeb.length, sent: 0, retry: 0, deferred: 0 };
  for (const r of results.values()) counts[r.status]++;
  return json(counts);
});
