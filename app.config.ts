import type { ConfigContext, ExpoConfig } from 'expo/config';

// app.json holds the static identity; this layer adds what CI decides per build.
//
// BUILD_NUMBER: the TestFlight workflow sets it (run number.attempt, as in Souvie) so every upload
// gets a CFBundleVersion App Store Connect has not seen. Local builds keep app.json's value.
//
// TODO(sentry): the app has no Sentry SDK yet. When it is added (@sentry/react-native, org
// `on-set-fq`, EU region de.sentry.io, project `mobile`), read EXPO_PUBLIC_SENTRY_DSN here or at
// init and add the plugin; the workflow already passes vars.EXPO_PUBLIC_SENTRY_DSN through.
const BUILD_NUMBER_ENV = 'BUILD_NUMBER';

export default ({ config }: ConfigContext): ExpoConfig => {
  const buildNumber = process.env[BUILD_NUMBER_ENV]?.trim() || config.ios?.buildNumber;
  return {
    ...config,
    name: config.name ?? 'ON-SET',
    slug: config.slug ?? 'on-set',
    ios: { ...config.ios, buildNumber },
  };
};
