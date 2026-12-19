# Design system

Tokens live in `apps/mobile/src/theme/tokens.ts`; primitives in `src/components/ui`.

- **Type**: Fraunces for headings, DM Sans for body. The wall scale is larger for reading across a kitchen.
- **Colour**: warm neutral background, one accent, per-member colours chosen at sign-up and per-category colours on events.
- **Touch targets**: at least 48 px on phones and 64 px on the tablet.
- **Tablet**: landscape only, high contrast, dims at night (`useDisplayPower`), shows an offline badge when disconnected.
- **Tone**: calm and plain. Empty states say what to do next.
