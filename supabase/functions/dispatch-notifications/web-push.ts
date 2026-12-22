// Sends one message to one browser through its vendor's push service.
import * as webpush from 'web-push';

export interface VapidKeys {
  publicKey: string;
  privateKey: string;
}

export interface WebSubscription {
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

export type WebPushOutcome = { ok: true } | { ok: false; dead: boolean; error: string };

// Push services contact this address if our traffic misbehaves.
const SUBJECT = Deno.env.get('WEB_PUSH_SUBJECT') ?? 'https://kidlog-family.netlify.app';
// A phone that was off for longer than this doesn't need the reminder any more.
const TTL_SECONDS = 4 * 60 * 60;

export function generateVapidKeys(): VapidKeys {
  return webpush.generateVAPIDKeys();
}

export async function sendWebPush(
  sub: WebSubscription,
  payload: Record<string, unknown>,
  vapid: VapidKeys,
): Promise<WebPushOutcome> {
  try {
    const req = webpush.generateRequestDetails(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify(payload),
      { vapidDetails: { subject: SUBJECT, ...vapid }, TTL: TTL_SECONDS, urgency: 'high' },
    );
    const { 'Content-Length': _length, ...headers } = req.headers as Record<string, string | number>;
    const res = await fetch(req.endpoint, {
      method: 'POST',
      headers: Object.fromEntries(Object.entries(headers).map(([k, v]) => [k, String(v)])),
      body: req.body,
      redirect: 'manual',
      signal: AbortSignal.timeout(10_000),
    });
    const text = await res.text();
    if (res.ok) return { ok: true };
    // 404 and 410 mean the browser unsubscribed or the app was removed.
    const dead = res.status === 404 || res.status === 410;
    if (!dead) console.error('Web push HTTP', res.status, text.slice(0, 300));
    return { ok: false, dead, error: `web push ${res.status}` };
  } catch (err) {
    console.error('Web push failed', err);
    return { ok: false, dead: false, error: 'web push network' };
  }
}
