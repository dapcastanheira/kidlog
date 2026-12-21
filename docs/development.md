# Development

## Requirements

Node 22+, pnpm 10, Docker, the Supabase CLI (3.x), and Expo Go or a development build on a device.

## Run locally

```bash
pnpm install
pnpm db:start            # starts local Supabase in Docker
pnpm db:reset            # applies migrations
cp apps/mobile/.env.example apps/mobile/.env.local
# fill EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY from `supabase status`
pnpm mobile              # Expo dev server
```

On a real phone, use your computer's LAN IP in `EXPO_PUBLIC_SUPABASE_URL`, not `127.0.0.1`.

To use the tablet dashboard: on the tablet choose "Pair this tablet", then on a parent phone go to Settings → Kitchen display → Generate code.

## Tests

```bash
pnpm db:test             # pgTAP: RLS, invitations, health scrubbing, tablet limits
pnpm test                # vitest: recurrence engine
pnpm typecheck
```

End-to-end (web build, headless Chrome):

```bash
(cd tests/e2e && npm install)
cd apps/mobile && npx expo export -p web --output-dir /tmp/kidlog-web
npx serve -s /tmp/kidlog-web -l 8081 &
cd ../.. && node tests/e2e/flow.mjs   # screenshots go to /tmp/e2e/shots
```

## Database changes

Add a new file in `supabase/migrations`, run `pnpm db:reset`, then `pnpm db:types` to regenerate `packages/shared/src/database.types.ts`. Add a pgTAP test for any new policy.

## Push notifications locally

Push needs a development build on a real phone (Expo Go cannot receive remote push on Android) and an EAS project id (`npx eas-cli@latest init`).

To exercise the sender without real phones, run a stand-in for Expo's push API and point the function at it:

```bash
printf "DISPATCH_SECRET=dev\nEXPO_PUSH_URL=http://<host-ip>:9099/\n" > supabase/functions/.env
supabase functions serve --env-file supabase/functions/.env
curl -X POST http://127.0.0.1:54321/functions/v1/dispatch-notifications -H 'x-dispatch-secret: dev'
```

Locally the cron job is a no-op until the Vault secret `project_url` exists (see below).

## Production setup (not done yet)

- Supabase project in an EU region; enable anonymous sign-ins (used by the tablet) and set redirect URLs `kidlog://**`.
- Expo account and EAS builds; Apple Developer account for iOS push (upload the APNs key with `eas credentials`), Firebase project for Android push (FCM v1 key in EAS).
- Deploy the sender and wire the schedule. `dispatch_secret` and the web push keys create themselves in Vault, so only the project URL is set by hand (done on the live project on 2026-12-21):

```bash
supabase functions deploy dispatch-notifications       # optional secret: EXPO_ACCESS_TOKEN=<token>
```

```sql
select vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
```
