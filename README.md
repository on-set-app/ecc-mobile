# Egyptian Casting Platform — Mobile

Standalone Expo client. Arabic-first, RTL-default.

## Relationship to the backend

This repo is independent of `ecc-backend`. There is **no shared code** between them.
When the backend changes a DTO, the corresponding Zod schema in this repo must be
updated manually. API stability is guaranteed by URL versioning (`/v1/...`) and
integration tests on the backend side.

## Stack

- Expo SDK 54 + Expo Router
- React Native 0.81, React 19
- TypeScript 5
- React Native Reanimated (for Liquid Glass animations)
- i18next for AR/EN + RTL flip *(to add)*
- Zustand for client state *(to add)*
- TanStack Query for server state *(to add)*
- Zod — schemas duplicated from backend, owned locally under `src/shared/` *(to add)*
- Fonts: Cairo (Arabic) + Inter Tight (Latin) *(to add)*

## Quick start

```bash
pnpm install
pnpm start            # launches Expo dev tools
pnpm ios              # iOS simulator (macOS only)
pnpm android          # Android emulator
pnpm web              # web build
```

## Scripts

| Command | Purpose |
|---------|---------|
| `pnpm start` | Start Expo dev server |
| `pnpm ios` / `pnpm android` / `pnpm web` | Run on target platform |
| `pnpm lint` | ESLint |
| `pnpm reset-project` | Move starter files to `app-example/`, start fresh |

## API base URL

Configured via `EXPO_PUBLIC_API_URL` env var. Defaults to local dev:
- iOS simulator: `http://localhost:3000/v1`
- Android emulator: `http://10.0.2.2:3000/v1`
