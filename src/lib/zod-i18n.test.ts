import { z } from 'zod';

import { formatZodIssue, formatZodIssues, localizeRefineMessage } from './zod-i18n';

// =============================================================================
// zod-i18n unit tests
// -----------------------------------------------------------------------------
// Covers the (path, code, origin/format) → translation key mapping. The `t`
// passed in is a stub that returns either:
//   - the requested key when found in the table (so we can assert which key
//     was looked up)
//   - the fallback `defaultValue` otherwise (mirroring real i18next behavior)
// This lets us verify the resolution order: field-specific → generic → raw.
// =============================================================================

type TranslationTable = Record<string, string>;

function makeT(table: TranslationTable = {}) {
  return ((key: string, options?: { defaultValue?: string; min?: number; max?: number }) => {
    if (key in table) {
      let value = table[key];
      if (options?.min !== undefined) value = value.replace('{{min}}', String(options.min));
      if (options?.max !== undefined) value = value.replace('{{max}}', String(options.max));
      return value;
    }
    return options?.defaultValue ?? key;
  }) as never;
}

// Helper: parse with a schema and return the first issue.
function firstIssue(parse: () => unknown) {
  try {
    parse();
    throw new Error('Expected parse to fail');
  } catch (err) {
    if (err instanceof z.ZodError) return err.issues[0];
    throw err;
  }
}

describe('formatZodIssue', () => {
  it('resolves field-specific key when present', () => {
    const schema = z.object({ description: z.string().min(10) });
    const issue = firstIssue(() => schema.parse({ description: 'short' }));
    const t = makeT({ 'validation.description.tooShort': 'Description must be at least {{min}} characters' });

    const message = formatZodIssue(issue, t);

    expect(message).toBe('Description must be at least 10 characters');
  });

  it('falls back to generic key when field-specific is missing', () => {
    const schema = z.object({ unknownField: z.string().min(5) });
    const issue = firstIssue(() => schema.parse({ unknownField: 'hi' }));
    const t = makeT({ 'validation.generic.tooShort': 'Must be at least {{min}} characters' });

    const message = formatZodIssue(issue, t);

    expect(message).toBe('Must be at least 5 characters');
  });

  it('falls back to raw issue.message as last resort', () => {
    const schema = z.object({ x: z.string().min(3) });
    const issue = firstIssue(() => schema.parse({ x: 'a' }));
    const t = makeT({}); // empty table — nothing matches

    const message = formatZodIssue(issue, t);

    // Raw Zod 4 message format. Just assert it's a non-empty string.
    expect(message).toEqual(expect.any(String));
    expect(message.length).toBeGreaterThan(0);
  });

  it('discriminates too_small by origin: array → tooFew, number → tooLow, string → tooShort', () => {
    const t = makeT({
      'validation.generic.tooFew': 'TOO_FEW',
      'validation.generic.tooLow': 'TOO_LOW',
      'validation.generic.tooShort': 'TOO_SHORT',
    });

    const arrayIssue = firstIssue(() =>
      z.object({ arr: z.array(z.string()).min(2) }).parse({ arr: ['a'] }),
    );
    expect(formatZodIssue(arrayIssue, t)).toBe('TOO_FEW');

    const numberIssue = firstIssue(() =>
      z.object({ n: z.number().min(10) }).parse({ n: 5 }),
    );
    expect(formatZodIssue(numberIssue, t)).toBe('TOO_LOW');

    const stringIssue = firstIssue(() =>
      z.object({ s: z.string().min(3) }).parse({ s: 'a' }),
    );
    expect(formatZodIssue(stringIssue, t)).toBe('TOO_SHORT');
  });

  it('discriminates too_big by origin: array → tooMany, number → tooHigh, string → tooLong', () => {
    const t = makeT({
      'validation.generic.tooMany': 'TOO_MANY',
      'validation.generic.tooHigh': 'TOO_HIGH',
      'validation.generic.tooLong': 'TOO_LONG',
    });

    const arrayIssue = firstIssue(() =>
      z.object({ arr: z.array(z.string()).max(1) }).parse({ arr: ['a', 'b'] }),
    );
    expect(formatZodIssue(arrayIssue, t)).toBe('TOO_MANY');

    const numberIssue = firstIssue(() =>
      z.object({ n: z.number().max(5) }).parse({ n: 10 }),
    );
    expect(formatZodIssue(numberIssue, t)).toBe('TOO_HIGH');

    const stringIssue = firstIssue(() =>
      z.object({ s: z.string().max(3) }).parse({ s: 'too long' }),
    );
    expect(formatZodIssue(stringIssue, t)).toBe('TOO_LONG');
  });

  it('maps invalid_format url → invalidUrl, email → invalidEmail', () => {
    const t = makeT({
      'validation.generic.invalidUrl': 'BAD_URL',
      'validation.generic.invalidEmail': 'BAD_EMAIL',
    });

    const urlIssue = firstIssue(() =>
      z.object({ url: z.string().url() }).parse({ url: 'not-a-url' }),
    );
    expect(formatZodIssue(urlIssue, t)).toBe('BAD_URL');

    const emailIssue = firstIssue(() =>
      z.object({ email: z.string().email() }).parse({ email: 'not-an-email' }),
    );
    expect(formatZodIssue(emailIssue, t)).toBe('BAD_EMAIL');
  });

  it('rewrites known custom refine messages (shootEnd / ageMax / payAmountEgp)', () => {
    const t = makeT({
      'validation.shootEnd.afterStart': 'END_AFTER_START',
      'validation.ageMax.afterMin': 'AGE_MAX_AFTER_MIN',
    });

    const issue = {
      code: 'custom',
      path: ['shootEnd'],
      message: 'shootEnd must be on or after shootStart',
    } as unknown as z.ZodIssue;
    expect(formatZodIssue(issue, t)).toBe('END_AFTER_START');

    const ageIssue = {
      code: 'custom',
      path: ['ageMax'],
      message: 'ageMax must be on or after ageMin',
    } as unknown as z.ZodIssue;
    expect(formatZodIssue(ageIssue, t)).toBe('AGE_MAX_AFTER_MIN');
  });

  it('rewrites the role height and weight order refines (decision 14)', () => {
    const t = makeT({
      'validation.heightMaxCm.afterMin': 'HEIGHT_MAX_AFTER_MIN',
      'validation.weightMaxKg.afterMin': 'WEIGHT_MAX_AFTER_MIN',
    });
    const heightIssue = {
      code: 'custom',
      path: ['heightMaxCm'],
      message: 'heightMaxCm must be on or after heightMinCm',
    } as unknown as z.ZodIssue;
    const weightIssue = {
      code: 'custom',
      path: ['weightMaxKg'],
      message: 'weightMaxKg must be on or after weightMinKg',
    } as unknown as z.ZodIssue;
    expect(formatZodIssue(heightIssue, t)).toBe('HEIGHT_MAX_AFTER_MIN');
    expect(formatZodIssue(weightIssue, t)).toBe('WEIGHT_MAX_AFTER_MIN');
  });

  it('localizes a known refine sentence the server sends as plain text (409)', () => {
    const t = makeT({ 'validation.heightMaxCm.afterMin': 'HEIGHT_MAX_AFTER_MIN' });
    expect(localizeRefineMessage('heightMaxCm must be on or after heightMinCm', t)).toBe(
      'HEIGHT_MAX_AFTER_MIN',
    );
    expect(localizeRefineMessage('Something else entirely', t)).toBeNull();
  });

  it('maps an enum mismatch (invalid_value) to invalidChoice, never the raw option list', () => {
    const schema = z.object({ type: z.enum(['FILM', 'TV', 'COMMERCIAL']) });
    const issue = firstIssue(() => schema.parse({ type: undefined }));
    const t = makeT({ 'validation.type.invalidChoice': 'Pick a project type.' });

    expect(issue.code).toBe('invalid_value');
    expect(formatZodIssue(issue, t)).toBe('Pick a project type.');
  });

  it('falls back to the generic invalidChoice for an enum field with no override', () => {
    const schema = z.object({ gender: z.enum(['MALE', 'FEMALE']) });
    const issue = firstIssue(() => schema.parse({ gender: 'OTHER' }));
    const t = makeT({ 'validation.generic.invalidChoice': 'Pick one of the available options' });

    expect(formatZodIssue(issue, t)).toBe('Pick one of the available options');
  });

  it('rewrites the foundedYear refine instead of leaking the field name', () => {
    const t = makeT({ 'validation.foundedYear.notFuture': "Year founded can't be in the future." });
    const issue = {
      code: 'custom',
      path: ['foundedYear'],
      message: 'foundedYear cannot be in the future',
    } as unknown as z.ZodIssue;

    expect(formatZodIssue(issue, t)).toBe("Year founded can't be in the future.");
  });

  it.each(['shootStart', 'shootEnd', 'applyDeadline'])(
    'rewrites the %s past-date refine instead of leaking the field name',
    (field) => {
      const t = makeT({ [`validation.${field}.notPast`]: 'Pick a date from today on.' });
      const issue = {
        code: 'custom',
        path: [field],
        message: `${field} cannot be in the past`,
      } as unknown as z.ZodIssue;

      expect(formatZodIssue(issue, t)).toBe('Pick a date from today on.');
    },
  );

  it('falls back to a generic past-date message for other fields', () => {
    const t = makeT({ 'validation.generic.notPast': 'Dates must be today or later.' });
    const issue = {
      code: 'custom',
      path: ['shootDays'],
      message: 'shootDays cannot be in the past',
    } as unknown as z.ZodIssue;

    expect(formatZodIssue(issue, t)).toBe('Dates must be today or later.');
  });

  it('returns issue.message verbatim for unrecognized custom messages', () => {
    const issue = {
      code: 'custom',
      path: ['unknown'],
      message: 'Some bespoke business rule failed',
    } as unknown as z.ZodIssue;
    const t = makeT({});

    expect(formatZodIssue(issue, t)).toBe('Some bespoke business rule failed');
  });
});

describe('formatZodIssues', () => {
  it('returns one entry per unique message', () => {
    const schema = z.object({ a: z.string().min(3), b: z.string().min(3) });
    let issues: z.ZodIssue[];
    try {
      schema.parse({ a: 'x', b: 'y' });
      throw new Error('expected fail');
    } catch (err) {
      if (!(err instanceof z.ZodError)) throw err;
      issues = err.issues;
    }
    const t = makeT({ 'validation.generic.tooShort': 'TOO_SHORT' });

    const messages = formatZodIssues(issues, t);

    // Both a and b mapped to TOO_SHORT — de-duplication keeps it as one.
    expect(messages).toEqual(['TOO_SHORT']);
  });

  it('preserves order for distinct messages', () => {
    const schema = z.object({
      title: z.string().min(2),
      url: z.string().url(),
    });
    let issues: z.ZodIssue[];
    try {
      schema.parse({ title: 'x', url: 'not-url' });
      throw new Error('expected fail');
    } catch (err) {
      if (!(err instanceof z.ZodError)) throw err;
      issues = err.issues;
    }
    const t = makeT({
      'validation.title.tooShort': 'TITLE_TOO_SHORT',
      'validation.generic.invalidUrl': 'BAD_URL',
    });

    const messages = formatZodIssues(issues, t);

    expect(messages).toEqual(['TITLE_TOO_SHORT', 'BAD_URL']);
  });
});
