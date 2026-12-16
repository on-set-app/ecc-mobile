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
// Universal links / App Links (talent referral program, docs/referral/CONTRACT.md §1): invite
// links https://on-set.app/i/<code> open the app. Production variant only — the dev build has its
// own bundle ID, which the domain's apple-app-site-association / assetlinks.json do not list.
// The Associated Domains capability must be enabled on the App ID before this ships.
const BUILD_NUMBER_ENV = 'BUILD_NUMBER';
const APP_VARIANT_ENV = 'APP_VARIANT';
const DEV_VARIANT = 'development';
const DEV_BUNDLE_SUFFIX = '.dev';
const INVITE_LINK_HOST = 'on-set.app';
const INVITE_LINK_PATH_PREFIX = '/i/';
const IOS_ASSOCIATED_DOMAINS = [`applinks:${INVITE_LINK_HOST}`];
const ANDROID_INVITE_INTENT_FILTER = {
  action: 'VIEW',
  autoVerify: true,
  data: [{ scheme: 'https', host: INVITE_LINK_HOST, pathPrefix: INVITE_LINK_PATH_PREFIX }],
  category: ['BROWSABLE', 'DEFAULT'],
};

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
      ...(isDev ? {} : { associatedDomains: IOS_ASSOCIATED_DOMAINS }),
    },
    android: {
      ...config.android,
      ...(isDev ? {} : { intentFilters: [ANDROID_INVITE_INTENT_FILTER] }),
    },
  };
};
