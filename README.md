# KIDLOG

A calm family organiser for two parents and an always-on kitchen tablet.

- **Phone app** (iOS and Android, Expo): Home, Calendar, Children, Tasks, Settings.
- **Tablet dashboard** (Lenovo ~12" Android, landscape, always on): Family Overview, Calendar Focus and Family Wall.
- **Backend**: Supabase (Postgres with row-level security, Auth, Realtime, Storage).

## What works today (MVP slice)

- Email sign-up and sign-in, family creation, inviting the second parent by link.
- Child profiles with guardians, emergency contacts and milestones.
- Shared calendar with categories, attendees, reminders and recurring events (RRULE, DST-safe).
- Tasks with assignees, due dates and a shared shopping list.
- Medical appointments and vaccinations. The shared calendar only shows "Doctor appointment · Lea"; details stay parents-only.
- Tablet pairing with a 6-digit code. The tablet gets a limited "dashboard" role with no access to health details.
- Realtime sync across both phones and the tablet, plus offline caching and an offline indicator.
- Push notifications: event, health and task reminders (DST-safe, including repeating events), partner updates, quiet hours and per-person preferences.

Next milestones: photo uploads, GDPR export and family deletion in the UI, recurring task regeneration, store builds.

## Layout

```
apps/mobile        Expo app (phone + tablet dashboard), routes in src/app
packages/shared    Zod schemas, recurrence engine, generated database types
supabase           migrations, pgTAP tests, local config
tests/e2e          Playwright script driving the web build through the main flow
docs               architecture, database, design system, development
```

See [docs/development.md](docs/development.md) to run it locally.
