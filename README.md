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

## Native identity verification

Identity capture uses `@didit-protocol/sdk-react-native` inside the iOS/Android
app. Install a new development or TestFlight build after changing this SDK;
Expo Go and older binaries cannot load it. The screen explains when a native
build is required. The Expo plugin selects `core` on both platforms: native
camera capture without NFC or Didit's optional location module.

The authenticated backend creates or resumes a session and returns its
`sessionToken`. Deploy that backend contract before distributing this app.
The app passes the token and its Arabic/English language to the SDK. SDK
completion, cancellation and errors refresh the backend status; the SDK's
verdict never grants an ON-SET identity badge. Provider API keys remain on the
server, and SDK debug logging is disabled.

The development environment uses Didit sandbox; simulated approval must show
“Test verification passed” and must not grant a real verified badge. On a
physical device, check both languages, camera permission denial/retry,
cancellation/resume, and returning after capture. Native camera behavior needs
physical-device testing even when unit tests and archive builds pass.

Reference: [Didit React Native SDK](https://github.com/didit-protocol/sdk-react-native).

## Push delivery credentials

The in-app notification list is stored by the backend. Push alerts are delivered
separately through Expo and APNs on iOS. Our GitHub TestFlight workflow signs and
uploads the app, but does not configure Expo's push credentials.

The Expo project `@mariosobhy/on-set` (`254b8e86-a997-490a-9c2e-09fc3102db9c`)
needs an Apple Push Notifications key assigned to bundle ID `app.on-set` under
Apple team `LY8LHRDJ97`. This association is configured in Expo credentials;
the private key belongs there, never in the app or this repository. An App
Store Connect upload key is a separate credential and cannot replace it.

For a missing alert, check the backend's `PushService` logs first. A message
such as “Could not find APNs credentials” means the device registered but Expo
cannot authenticate with Apple. After correcting the credential, verify both
the Expo delivery receipt and arrival on the phone; an accepted push ticket
alone does not prove delivery. The `SILENT` notification tier intentionally
appears only in the in-app list.

Reference: [Expo push troubleshooting](https://docs.expo.dev/push-notifications/faq/).
