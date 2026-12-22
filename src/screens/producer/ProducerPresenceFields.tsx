import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';

import {
  Button,
  FieldError,
  FormSheet,
  Input,
  ListGroup,
  ListRow,
  SearchField,
  Stack,
  Text,
} from '@/src/design/components';
import { CheckGlyph } from '@/src/design/icons/glyphs';
import { useTheme } from '@/src/design/theme';
import type { FormErrors } from '@/src/design/use-form-errors';
import { ltrIsolate } from '@/src/lib/bidi';
import { countryLabel, countryOptions } from '@/src/lib/country-labels';
import { canAddPortfolioLink } from '@/src/lib/producer-profile-update';
import {
  isHttpsUrlWithHost,
  PRODUCER_PORTFOLIO_LINKS_MAX,
  PRODUCER_WEBSITE_MAX_LENGTH,
} from '@/src/shared/dto/producer';
import type { CountryCode } from '@/src/shared/taxonomy/countries';

import { PORTFOLIO_LINK_FIELDS, type ProducerEditField } from './ProducerAccountFields';

// =============================================================================
// Edit company profile — the UX phase B3b parts: the country (a searchable
// sheet of ISO countries, the current one on top), up to five https
// portfolio links, and the sign-in phone, read-only (it changes through the
// phone flow, never here). And, for whoever views the company page, the
// country and the portfolio links (each opens in the browser).
// =============================================================================

const CHECK_SIZE = 18;

export function CountryField({
  value,
  onChange,
}: {
  /** The stored code; one this build does not know shows as the code. */
  readonly value: string;
  readonly onChange: (code: CountryCode) => void;
}) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const close = () => {
    setOpen(false);
    setQuery('');
  };
  const options = countryOptions(lang, query, value);

  return (
    <>
      <ListGroup>
        <ListRow
          title={t('profile.producer.country')}
          value={countryLabel(value, lang)}
          onPress={() => setOpen(true)}
          accessibilityLabel={t('profile.producer.countryA11y', { country: countryLabel(value, lang) })}
        />
      </ListGroup>
      <FormSheet
        visible={open}
        title={t('profile.producer.country')}
        onCancel={close}
        fill
        header={
          <SearchField
            value={query}
            onChangeText={setQuery}
            placeholder={t('profile.producer.countrySearch')}
            clearLabel={t('search.clearSearch')}
            autoCorrect={false}
          />
        }
      >
        {options.length > 0 ? (
          <ListGroup>
            {options.map((code) => (
              <ListRow
                key={code}
                title={countryLabel(code, lang)}
                chevron={false}
                selected={code === value}
                trailing={code === value ? <CheckGlyph size={CHECK_SIZE} color={theme.text.primary} /> : undefined}
                onPress={() => {
                  onChange(code);
                  close();
                }}
              />
            ))}
          </ListGroup>
        ) : (
          <Text variant="callout" tone="secondary" align="center">
            {t('profile.producer.countryNone')}
          </Text>
        )}
      </FormSheet>
    </>
  );
}

export function PortfolioLinksInputs({
  links,
  onChange,
  formErrors,
}: {
  readonly links: readonly string[];
  readonly onChange: (next: string[]) => void;
  readonly formErrors: FormErrors<ProducerEditField>;
}) {
  const { t } = useTranslation();
  const error = formErrors.errorFor('portfolioLinks');
  // A stable key per box, so removing one keeps the others' focus and text.
  const [boxes, setBoxes] = useState(() => ({ keys: links.map((_, i) => i), next: links.length }));
  let current = boxes;
  if (boxes.keys.length !== links.length) {
    // The links were replaced from outside (the profile loaded): new keys.
    current = { keys: links.map((_, i) => boxes.next + i), next: boxes.next + links.length };
    setBoxes(current);
  }
  const boxKeys = current.keys;
  const remove = (index: number) => {
    // The removed box's error goes; the later boxes' errors move up with them.
    formErrors.removeListRow(PORTFOLIO_LINK_FIELDS, index);
    setBoxes({ keys: boxKeys.filter((_, i) => i !== index), next: current.next });
    onChange(links.filter((_, i) => i !== index));
  };
  const add = () => {
    setBoxes({ keys: [...boxKeys, current.next], next: current.next + 1 });
    onChange([...links, '']);
  };
  return (
    <View ref={formErrors.fieldRef('portfolioLinks')} collapsable={false}>
      <Stack gap={3}>
        <Stack gap={1}>
          <Text variant="subhead" weight="600" accessibilityRole="header">
            {t('profile.producer.portfolio')}
          </Text>
          <Text variant="footnote" tone="secondary">
            {t('profile.producer.portfolioHelper', { max: PRODUCER_PORTFOLIO_LINKS_MAX })}
          </Text>
        </Stack>
        {links.map((link, index) => (
          <Input
            key={boxKeys[index]}
            accessibilityLabel={t('profile.producer.portfolioLinkA11y', { n: index + 1 })}
            value={link}
            onChangeText={(v) => onChange(links.map((l, i) => (i === index ? v : l)))}
            // Each box is its own field: a client or server error sits under its link.
            ref={formErrors.inputRef(PORTFOLIO_LINK_FIELDS[index])}
            onBlur={() => formErrors.blur(PORTFOLIO_LINK_FIELDS[index])}
            error={formErrors.errorFor(PORTFOLIO_LINK_FIELDS[index])}
            placeholder="https://…"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            maxLength={PRODUCER_WEBSITE_MAX_LENGTH}
            trailing={
              <Button
                label={t('profile.producer.portfolioRemove')}
                accessibilityLabel={t('profile.producer.portfolioRemoveA11y', { n: index + 1 })}
                variant="ghost"
                size="sm"
                onPress={() => remove(index)}
              />
            }
          />
        ))}
        {error ? <FieldError message={error} ref={formErrors.errorRef('portfolioLinks')} /> : null}
        {canAddPortfolioLink(links) ? (
          <Button
            label={t('profile.producer.portfolioAdd')}
            variant="secondary"
            size="md"
            onPress={add}
          />
        ) : null}
      </Stack>
    </View>
  );
}

/** The sign-in phone, read-only. */
export function ProducerPhoneRow({ phone }: { readonly phone: string }) {
  const { t } = useTranslation();
  return (
    <ListGroup footer={t('profile.producer.phoneFooter')}>
      <ListRow kind="fact" title={t('profile.producer.phone')} value={ltrIsolate(phone)} />
    </ListGroup>
  );
}


/** "vimeo.com/nile" for "https://vimeo.com/nile". */
function shownLink(url: string): string {
  return url.replace(/^https?:\/\//i, '').replace(/\/$/, '');
}

/** The company page's country and portfolio links (what the server sends). */
export function ProducerPresenceFacts({
  country,
  portfolioLinks,
}: {
  readonly country?: string;
  readonly portfolioLinks?: readonly string[];
}) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const links = portfolioLinks ?? [];
  return (
    <>
      {country ? (
        <ListGroup>
          <ListRow kind="fact" title={t('profile.producer.country')} value={countryLabel(country, lang)} />
        </ListGroup>
      ) : null}
      {links.length > 0 ? (
        <ListGroup header={t('profile.producer.portfolio')}>
          {links.map((url) =>
            // Only an https link opens; anything else the server sent shows as text.
            isHttpsUrlWithHost(url) ? (
              <ListRow
                key={url}
                title={ltrIsolate(shownLink(url))}
                accessibilityLabel={t('profile.producer.portfolioOpenA11y', { link: shownLink(url) })}
                onPress={() => void Linking.openURL(url).catch(() => undefined)}
              />
            ) : (
              <ListRow key={url} kind="fact" title={ltrIsolate(shownLink(url))} />
            ),
          )}
        </ListGroup>
      ) : null}
    </>
  );
}
