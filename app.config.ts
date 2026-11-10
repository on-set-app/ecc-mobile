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
const BUILD_NUMBER_ENV = 'BUILD_NUMBER';
const APP_VARIANT_ENV = 'APP_VARIANT';
const DEV_VARIANT = 'development';
const DEV_BUNDLE_SUFFIX = '.dev';

export default ({ config }: ConfigContext): ExpoConfig => {
  const buildNumber = process.env[BUILD_NUMBER_ENV]?.trim() || config.ios?.buildNumber;
  const isDev = process.env[APP_VARIANT_ENV] === DEV_VARIANT;
  const name = config.name ?? 'ON-SET';
  const scheme = typeof config.scheme === 'string' ? config.scheme : 'onset';
  return {
    ...config,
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
