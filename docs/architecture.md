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
- The tablet signs in anonymously and redeems a pairing code to become a `dashboard` member. It can read non-health data and tick tasks or shopping items only through RPCs.

## Recurrence

Events store an RRULE plus an IANA time zone. `packages/shared/src/recurrence.ts` expands occurrences in wall-clock time and converts them with `@date-fns/tz`, so a 17:00 weekly lesson stays at 17:00 across DST. `event_exceptions` holds single-occurrence edits and cancellations.
