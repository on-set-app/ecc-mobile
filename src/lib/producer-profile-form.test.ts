import { isOptionalUrlValid, producerProfileIssues } from './producer-profile-form';

const VALID = {
  companyName: 'Studio Misr',
  governorate: 'Cairo',
  city: 'Nasr City',
  website: '',
  phone: '1012345678',
};

describe('producerProfileIssues', () => {
  it('has nothing to say about a complete profile', () => {
    expect(producerProfileIssues(VALID)).toEqual({});
  });

  it('names every field that is missing or wrong, each under its own key', () => {
    expect(
      producerProfileIssues({ companyName: ' a ', governorate: 'Cairo', city: null, website: 'nope', phone: '12' }),
    ).toEqual({
      companyName: 'producerWizard.errors.companyName',
      location: 'producerWizard.errors.location',
      website: 'producerWizard.errors.website',
      phone: 'validation.phone.invalidFormat',
    });
  });
});

describe('isOptionalUrlValid', () => {
  it('takes an empty value or a parseable URL', () => {
    expect(isOptionalUrlValid('  ')).toBe(true);
    expect(isOptionalUrlValid('https://example.com')).toBe(true);
    expect(isOptionalUrlValid('example')).toBe(false);
  });
});
