# Egyptian Casting Platform — Mobile

Standalone Expo client for the Egyptian Casting Platform. Arabic-first, RTL-default.

## Status

Not yet scaffolded. Next step:

```bash
pnpm dlx create-expo-app@latest . --template blank-typescript
```

## Relationship to the backend

This repo is independent of `ecc-backend`. There is **no shared code** between them.
When the backend changes a DTO, the corresponding Zod schema in this repo must be
updated manually. API stability is guaranteed by URL versioning (`/v1/...`) and
integration tests on the backend side.

## Planned stack

- Expo SDK 52 + Expo Router
- TypeScript 5
- React Native Reanimated (for Liquid Glass animations)
- i18next for AR/EN + RTL flip
- Zustand for client state
- TanStack Query for server state
- Fonts: Cairo (Arabic) + Inter Tight (Latin)
- Zod (schemas duplicated from backend, owned locally)

## API base URL

Configured via `EXPO_PUBLIC_API_URL` env var. Defaults to local dev:
- iOS simulator: `http://localhost:3000/v1`
- Android emulator: `http://10.0.2.2:3000/v1`
