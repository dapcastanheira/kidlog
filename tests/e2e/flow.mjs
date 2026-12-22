// End-to-end check of the spec's first vertical slice, driven in Chrome
// against the web build and the local Supabase stack.
import { chromium } from 'playwright-core';

const BASE = 'http://localhost:8081';
const SHOTS = process.argv[2] ?? '/tmp/e2e/shots';
const stamp = Date.now();
const dad = { email: `dad${stamp}@example.com`, password: 'password123', name: 'Daniel' };
const mum = { email: `mum${stamp}@example.com`, password: 'password123', name: 'Ana' };
const log = (...a) => console.log(`[${((Date.now() - stamp) / 1000).toFixed(1)}s]`, ...a);

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 };
const tabletOpts = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 };

async function newPage(opts, label) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log(`[${label} pageerror]`, e.message));
  page.on('console', (m) => m.type() === 'error' && console.log(`[${label} console]`, m.text().slice(0, 300)));
  return { ctx, page };
}
const shot = (page, name) => page.screenshot({ path: `${SHOTS}/${name}.png` });
const tap = (page, text, opts = {}) => page.getByText(text, { exact: true, ...opts }).first().click();
const fill = (page, label, value) => page.getByLabel(label, { exact: true }).first().fill(value);
const see = (page, text, timeout = 15000) => page.getByText(text, { exact: false }).first().waitFor({ timeout });

async function signUp(page, who) {
  await tap(page, 'Create an account');
  await fill(page, 'Your first name', who.name);
  await fill(page, 'Email', who.email);
  await fill(page, 'Password', who.password);
  await tap(page, 'Create account');
}

// ---- Dad creates the family ------------------------------------------------
const D = await newPage(phone, 'dad');
await D.page.goto(BASE);
await see(D.page, 'Family life, in sync.');
await shot(D.page, '01-welcome');
await signUp(D.page, dad);
await see(D.page, "Let's set up your family");
await fill(D.page, 'Family name', 'The Castanheiras');
await tap(D.page, 'Create family');
await see(D.page, 'Nothing scheduled today', 20000);
log('Dad created the family');
await shot(D.page, '02-dad-home-empty');

// ---- Dad adds a child --------------------------------------------------------
await D.page.getByLabel('Children', { exact: true }).click();
await see(D.page, 'Add your first child');
await shot(D.page, '03-children-empty');
await tap(D.page, 'Add a child');
await fill(D.page, 'First name', 'Lea');
await fill(D.page, 'Date of birth', '2022-03-14');
await tap(D.page, 'Save');
await see(D.page, 'Coming up');
log('Child Lea created');
await shot(D.page, '04-child-profile');
await D.page.getByLabel('Back', { exact: true }).click();

// ---- Dad invites Mum -----------------------------------------------------------
await D.page.getByLabel('Settings', { exact: true }).click();
await tap(D.page, 'Invite a parent');
await tap(D.page, 'Create invite link');
await see(D.page, 'Invite link ready');
const link = await D.page.getByText(/^kidlog:\/\/invite\//).first().innerText();
const token = link.replace('kidlog://invite/', '').trim();
log('Invite token created', token.slice(0, 6) + '…');
await shot(D.page, '05-invite');
await D.page.getByLabel('Close', { exact: true }).click();

// ---- Mum joins from the link ------------------------------------------------
const M = await newPage(phone, 'mum');
await M.page.goto(`${BASE}/invite/${token}`);
await see(M.page, 'Create your account');
await fill(M.page, 'Your first name', mum.name);
await fill(M.page, 'Email', mum.email);
await fill(M.page, 'Password', mum.password);
await tap(M.page, 'Create account');
await see(M.page, 'Join The Castanheiras', 20000);
await shot(M.page, '06-mum-invite');
await tap(M.page, 'Join family');
await see(M.page, 'Good', 20000);
log('Mum joined');

// ---- Dad pairs the tablet -------------------------------------------------------
await D.page.goto(`${BASE}/settings/display`);
await tap(D.page, 'Show pairing code');
await see(D.page, 'Expires in');
const code = (await D.page.getByText(/^\d{6}$/).first().innerText()).trim();
log('Pairing code', code);
await shot(D.page, '07-pairing-code');

const T = await newPage(tabletOpts, 'tablet');
await T.page.goto(BASE);
await tap(T.page, 'Set up this device as a family display');
await fill(T.page, 'Pairing code', code);
await tap(T.page, 'Pair this device');
await see(T.page, 'Today', 20000);
await see(T.page, 'A free day', 20000);
log('Tablet paired and showing the dashboard');
await shot(T.page, '08-tablet-empty');

// ---- Dad adds an event; both phones and the tablet see it ---------------------
await D.page.goto(BASE);
await see(D.page, 'Today');
await D.page.getByLabel('Quick add', { exact: true }).click();
await tap(D.page, 'Event');
await D.page.getByPlaceholder("What's happening?").fill('Swimming lesson');
await tap(D.page, 'Lea');
await tap(D.page, 'Sports & activities');
await tap(D.page, 'Weekly');
await D.page.getByLabel(/^Starts time/).click();
await tap(D.page, '22:00');
await tap(D.page, 'Save');
await see(D.page, 'Swimming lesson', 15000);
log('Dad created "Swimming lesson"');
await shot(D.page, '09-dad-home-event');

await see(M.page, 'Swimming lesson', 15000);
log('Mum sees the event without reloading');
await shot(M.page, '10-mum-home-event');
await see(T.page, 'Swimming lesson', 15000);
log('Tablet shows the event without reloading');
await shot(T.page, '11-tablet-event');

// ---- Mum assigns a task to Dad; Dad completes it; Mum sees it -----------------
await M.page.getByLabel('Quick add', { exact: true }).click();
await tap(M.page, 'Task');
await M.page.getByPlaceholder('What needs doing?').fill('Book pediatrician appointment');
await tap(M.page, 'Daniel');
await tap(M.page, 'Tomorrow');
await tap(M.page, 'Save');
await see(D.page, 'Book pediatrician appointment', 15000);
log('Dad sees the task Mum assigned');
await D.page.getByLabel('Mark Book pediatrician appointment as done').first().click();
await M.page.getByLabel('Tasks', { exact: true }).click();
await M.page.getByText('Show completed (1)').waitFor({ timeout: 15000 });
log('Mum sees the task completed');

// ---- Tablet goes offline, recovers, and catches up ----------------------------
await T.ctx.setOffline(true);
await T.page.evaluate(() => window.dispatchEvent(new Event('offline')));
await see(T.page, 'Offline', 15000);
log('Tablet shows the offline indicator');
await shot(T.page, '12-tablet-offline');

await D.page.getByLabel('Quick add', { exact: true }).click();
await tap(D.page, 'Event');
await D.page.getByPlaceholder("What's happening?").fill('Kindergarten pickup');
await tap(D.page, 'Save');
await see(D.page, 'Kindergarten pickup');

await T.ctx.setOffline(false);
await T.page.evaluate(() => window.dispatchEvent(new Event('online')));
await see(T.page, 'Kindergarten pickup', 30000);
log('Tablet reconnected and shows the event created while offline');
await shot(T.page, '13-tablet-recovered');

// ---- Tablet restart keeps the session -----------------------------------------
await T.page.reload();
await see(T.page, 'Kindergarten pickup', 20000);
log('Tablet restart: session kept, dashboard back without signing in');

// ---- Modes -------------------------------------------------------------------
await T.page.getByLabel(/change view$/).click();
await T.page.getByRole('radio', { name: 'Calendar', exact: true }).click();
await T.page.waitForTimeout(1200);
await shot(T.page, '14-tablet-calendar');
await T.page.getByLabel(/change view$/).click();
await T.page.getByRole('radio', { name: 'Wall', exact: true }).click();
await T.page.waitForTimeout(1200);
await shot(T.page, '15-tablet-wall');

// ---- Phone calendar views --------------------------------------------------------
await D.page.getByLabel('Calendar', { exact: true }).click();
await D.page.waitForTimeout(1200);
await shot(D.page, '16-calendar-week');
await tap(D.page, 'Month');
await D.page.waitForTimeout(800);
await shot(D.page, '17-calendar-month');

// ---- Notification settings -----------------------------------------------------
await D.page.getByLabel('Settings', { exact: true }).click();
await tap(D.page, 'Notifications');
await see(D.page, 'Remind me about');
await see(D.page, 'Push notifications work in the KIDLOG app on a phone');
await D.page.getByLabel('Family updates', { exact: true }).click();
await tap(D.page, '22–07');
await D.page.waitForTimeout(800);
await shot(D.page, '18-notification-settings');
await D.page.reload();
await see(D.page, 'Remind me about', 20000);
const familyUpdates = await D.page.getByLabel('Family updates', { exact: true }).first().isChecked();
if (familyUpdates) throw new Error('Family updates switch did not persist');
log('Notification preferences saved and kept after reload');

log('ALL CHECKS PASSED');
await browser.close();
