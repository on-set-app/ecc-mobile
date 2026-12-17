import type { ConfigContext, ExpoConfig } from 'expo/config';

// app.json holds the static identity; this layer adds what CI decides per build.
//
// BUILD_NUMBER: the TestFlight workflow sets it (run number.attempt, as in Souvie) so every upload
// gets a CFBundleVersion App Store Connect has not seen. Local builds keep app.json's value.
//
// TODO(sentry): the app has no Sentry SDK yet. When it is added (@sentry/react-native, org
// `on-set-fq`, EU region de.sentry.io, project `mobile`), read EXPO_PUBLIC_SENTRY_DSN here or at
// init and add the plugin; the workflow already passes vars.EXPO_PUBLIC_SENTRY_DSN through.
//
// APP_VARIANT=development: the dev-build workflow makes "ON-SET Dev", a development build
// (expo-dev-client) that loads JS from Metro. It has its own bundle ID and URL scheme, so it
// installs next to the TestFlight app instead of replacing it.
//
// Google sign-in (2026-12-17): @react-native-google-signin/google-signin's config plugin needs the
// iOS URL scheme, the reversed iOS client id. It comes from GOOGLE_IOS_URL_SCHEME, else is derived
// from EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID (the same rule as googleIosUrlScheme in
// src/lib/social-auth.ts; app config cannot import app code). With neither, the plugin is left out
// and the app hides the Google button on iOS (no client id), so a build never breaks on it.
// The iOS client id and the URL scheme must come from the SAME build env: the scheme is baked into
// the binary at build time, while EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID is inlined into the JS bundle.
// An OTA update that adds the client id to a binary built without the scheme shows the Google
// button, and the native sign-in crashes on press. Add the id only with a new native build.
const BUILD_NUMBER_ENV = 'BUILD_NUMBER';
const APP_VARIANT_ENV = 'APP_VARIANT';
const DEV_VARIANT = 'development';
const DEV_BUNDLE_SUFFIX = '.dev';

const GOOGLE_IOS_URL_SCHEME_ENV = 'GOOGLE_IOS_URL_SCHEME';
const GOOGLE_IOS_CLIENT_ID_ENV = 'EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID';
const GOOGLE_SIGNIN_PLUGIN = '@react-native-google-signin/google-signin';
const GOOGLE_CLIENT_SUFFIX = '.apps.googleusercontent.com';
const GOOGLE_SCHEME_PREFIX = 'com.googleusercontent.apps.';

function googleIosUrlScheme(): string | null {
  const explicit = process.env[GOOGLE_IOS_URL_SCHEME_ENV]?.trim();
  if (explicit) return explicit;
  const clientId = process.env[GOOGLE_IOS_CLIENT_ID_ENV]?.trim();
  if (!clientId || !clientId.endsWith(GOOGLE_CLIENT_SUFFIX)) return null;
  const prefix = clientId.slice(0, -GOOGLE_CLIENT_SUFFIX.length);
  return prefix ? `${GOOGLE_SCHEME_PREFIX}${prefix}` : null;
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const buildNumber = process.env[BUILD_NUMBER_ENV]?.trim() || config.ios?.buildNumber;
  const isDev = process.env[APP_VARIANT_ENV] === DEV_VARIANT;
  const name = config.name ?? 'ON-SET';
  const scheme = typeof config.scheme === 'string' ? config.scheme : 'onset';
  const iosUrlScheme = googleIosUrlScheme();
  const plugins = [
    ...(config.plugins ?? []),
    ...(iosUrlScheme ? [[GOOGLE_SIGNIN_PLUGIN, { iosUrlScheme }] as [string, unknown]] : []),
  ];
  return {
    ...config,
    plugins,
    name: isDev ? `${name} Dev` : name,
    slug: config.slug ?? 'on-set',
    scheme: isDev ? `${scheme}-dev` : config.scheme,
    ios: {
      ...config.ios,
      buildNumber,
      bundleIdentifier: isDev
        ? `${config.ios?.bundleIdentifier}${DEV_BUNDLE_SUFFIX}`
        : config.ios?.bundleIdentifier,
    },
  };
};
