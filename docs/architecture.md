# Architecture

```
 Parent phones (Expo)  ─┐                      ┌─ Postgres + RLS
                        ├── supabase-js ──────►├─ Auth (email, anonymous for tablet)
 Kitchen tablet (Expo) ─┘   + Realtime         ├─ Realtime (postgres_changes)
                                               └─ Storage (private buckets)
```

## Client

- **Expo Router** (`apps/mobile/src/app`). A root gate uses `Stack.Protected` to choose between `(auth)`, `(onboarding)`, `(app)` (parents) and `(dashboard)` (tablet), based on session and family role.
- **TanStack Query** holds all server data, persisted to AsyncStorage (`networkMode: offlineFirst`). Cached values are plain JSON; derived values such as recurring occurrences are computed in `select`.
- **Zustand** keeps small client state (active family, pending invite).
- **Realtime**: one channel per family (`src/lib/realtime.ts`) subscribes to table changes filtered by `family_id` and invalidates queries. It reconnects with backoff, on network return and on app foreground.
- **Forms**: React Hook Form with Zod schemas from `packages/shared`.

## Tenancy and roles

Everything belongs to a family. `family_members.role` is one of `admin`, `parent`, `caregiver`, `dashboard`. Policies call SECURITY DEFINER helpers in the `private` schema (`is_family_member`, `is_family_parent`, ...).

- Parents read and write family data.
- Health tables (`medical_appointments`, `vaccinations`, `health_records`, `healthcare_providers`) are parents-only.
- Health events on the shared calendar are scrubbed by trigger: generic title, no location or description.
- The tablet signs in anonymously and redeems a pairing code to become a `dashboard` member. It can read non-health data and tick tasks or shopping items only through RPCs. It can also add events, tasks, doctor appointments, vaccinations and shopping items through the create-only `dashboard_create_*` RPCs; medical details typed there are readable by parents only. It edits and deletes events through `dashboard_update_*`, `dashboard_move_appointment` and `dashboard_delete_event`; health entries can be moved or deleted there, never read.

## Recurrence

Events store an RRULE plus an IANA time zone. `packages/shared/src/recurrence.ts` expands occurrences in wall-clock time and converts them with `@date-fns/tz`, so a 17:00 weekly lesson stays at 17:00 across DST. `event_exceptions` holds single-occurrence edits and cancellations.

## Notifications

```
 events / task_assignments ──trigger──► notifications (queue + inbox)
                                              ▲            │
 pg_cron (every minute) ─► dispatch_tick(): anything due? (every 15 min: always)
                              ▼
                           dispatch-notifications Edge Function
                             1. dispatch_candidates() → planReminders() → insert (dedupe_key)
                             2. claim_due_notifications() → Expo push API / web push
                             3. complete_notifications() (sent / retry / quiet-hours defer, drop dead tokens)
```

- **Reminders** are planned in TypeScript (`packages/shared/src/reminders.ts`) with the same recurrence engine as the calendar, so a weekly 17:00 lesson reminds at 16:30 local time all year. A reminder is sent only if its time is within the last 15 minutes, so an outage never causes a burst of stale reminders.
- **Family updates**: triggers queue "Ana added Swimming lesson" for the other parent and "Daniel gave you a task" for the assignee.
- **Privacy**: health events already carry a generic title ("Doctor appointment · Lea"); notification text never includes medical details.
- **Preferences** per person and family: event, health, task and family-update switches, default event reminder, quiet hours (in the family time zone).
- **Devices**: the app registers an Expo push token through `register_push_token` (moves the token if someone else signs in on the phone) and removes it on sign-out. The tablet never registers.
- **Web app**: the browser subscribes through `public/sw.js` and `register_web_push` stores its endpoint (only Apple, Google, Mozilla and Microsoft push hosts are accepted, because our server calls that URL). The dispatcher encrypts and signs each message with a VAPID key pair it generates on its first run and keeps in Vault. Replacing that pair would silently break every subscription. On iPhone, web push exists only after KIDLOG is added to the Home Screen (iOS 16.4+).
