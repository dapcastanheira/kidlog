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
cd apps/mobile && npx expo export -p web --output-dir /tmp/kidlog-web
npx serve -s /tmp/kidlog-web -l 8081 &
node tests/e2e/flow.mjs   # screenshots go to /tmp/e2e/shots
```

## Database changes

Add a new file in `supabase/migrations`, run `pnpm db:reset`, then `pnpm db:types` to regenerate `packages/shared/src/database.types.ts`. Add a pgTAP test for any new policy.

## Production setup (not done yet)

- Supabase project in an EU region; enable anonymous sign-ins (used by the tablet) and set redirect URLs `kidlog://**`.
- Expo account and EAS builds; Apple Developer account for iOS push.
