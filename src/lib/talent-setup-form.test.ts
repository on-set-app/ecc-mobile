import { CreateTalentProfileInput } from '../shared/dto/talent';
import { EMPTY_BASICS_DRAFT, type TalentBasicsDraft } from './onboarding-progress';
import {
  TALENT_BASICS_ERROR_COPY,
  buildCreateTalentProfile,
  initialDisplayName,
  latestAdultDob,
  talentBasicsIssues,
  talentBasicsReady,
} from './talent-setup-form';

const NOW = new Date('2026-06-15T12:00:00.000Z');

const VALID: TalentBasicsDraft = {
  displayName: 'Salma Adel',
  dob: '1998-03-02',
  gender: 'FEMALE',
  governorate: 'Cairo',
  city: 'Nasr City',
  phone: '1012345678',
  heightCm: '168',
  playingAgeMin: '22',
  playingAgeMax: '30',
};

describe('talentBasicsIssues', () => {
  it('has nothing to say about complete answers', () => {
    expect(talentBasicsIssues(VALID, NOW)).toEqual({});
    expect(talentBasicsReady(VALID, NOW)).toBe(true);
  });

  it('names each missing answer under its own field, one message per field', () => {
    expect(talentBasicsIssues(EMPTY_BASICS_DRAFT, NOW)).toEqual({
      displayName: TALENT_BASICS_ERROR_COPY.displayName,
      dob: TALENT_BASICS_ERROR_COPY.dob,
      gender: TALENT_BASICS_ERROR_COPY.gender,
      governorate: TALENT_BASICS_ERROR_COPY.governorate,
      phone: TALENT_BASICS_ERROR_COPY.phone,
    });
  });

  it('turns away anyone under 18, on the day of their 18th birthday too', () => {
    expect(talentBasicsIssues({ ...VALID, dob: '2008-06-16' }, NOW).dob).toBe(TALENT_BASICS_ERROR_COPY.dobUnderage);
    expect(talentBasicsIssues({ ...VALID, dob: '2008-06-15' }, NOW).dob).toBeUndefined();
  });

  it('offers no date of birth under 18 in the picker', () => {
    expect(latestAdultDob(NOW).toISOString()).toBe('2008-06-15T00:00:00.000Z');
  });

  it('takes an empty height and playing age, but not half a range or a wrong one', () => {
    expect(talentBasicsIssues({ ...VALID, heightCm: '', playingAgeMin: '', playingAgeMax: '' }, NOW)).toEqual({});
    expect(talentBasicsIssues({ ...VALID, heightCm: '90' }, NOW).heightCm).toBe(TALENT_BASICS_ERROR_COPY.heightCm);
    expect(talentBasicsIssues({ ...VALID, playingAgeMax: '' }, NOW).playingAge).toBe(
      TALENT_BASICS_ERROR_COPY.playingAgeBoth,
    );
    expect(talentBasicsIssues({ ...VALID, playingAgeMin: '35' }, NOW).playingAge).toBe(
      TALENT_BASICS_ERROR_COPY.playingAgeRange,
    );
    expect(talentBasicsIssues({ ...VALID, playingAgeMin: '12' }, NOW).playingAge).toBe(
      TALENT_BASICS_ERROR_COPY.playingAgeRange,
    );
  });
});

describe('initialDisplayName', () => {
  it('starts from the stage name, else the sign-up name', () => {
    expect(initialDisplayName({ fullName: 'Salma Adel', stageName: 'Salma' })).toBe('Salma');
    expect(initialDisplayName({ fullName: ' Salma Adel ', stageName: 'S' })).toBe('Salma Adel');
    expect(initialDisplayName({ fullName: 'Salma Adel' })).toBe('Salma Adel');
  });
});

describe('buildCreateTalentProfile', () => {
  it('builds a body POST /talents/me takes', () => {
    const body = buildCreateTalentProfile({ basics: VALID, categories: ['ACTOR', 'VOICE_OVER'], stageName: 'Salma' });
    const parsed = CreateTalentProfileInput.safeParse(body);
    expect(parsed.success).toBe(true);
    expect(body).toEqual({
      displayName: 'Salma Adel',
      stageName: 'Salma',
      dob: '1998-03-02T00:00:00.000Z',
      gender: 'FEMALE',
      governorate: 'Cairo',
      city: 'Nasr City',
      categories: ['ACTOR', 'VOICE_OVER'],
      heightCm: 168,
      playingAgeMin: 22,
      playingAgeMax: 30,
      languages: ['Arabic'],
      dialects: ['EGYPTIAN'],
    });
  });

  it('leaves out what was not answered, and the body still passes', () => {
    const body = buildCreateTalentProfile({
      basics: { ...VALID, city: null, heightCm: '', playingAgeMin: '', playingAgeMax: '' },
      categories: ['COMMERCIAL_TALENT'],
    });
    expect(body).not.toHaveProperty('city');
    expect(body).not.toHaveProperty('heightCm');
    expect(body).not.toHaveProperty('playingAgeMin');
    expect(body).not.toHaveProperty('stageName');
    expect(CreateTalentProfileInput.safeParse(body).success).toBe(true);
  });

  it('never sends a weight or skills: those are added from the profile', () => {
    const body = buildCreateTalentProfile({ basics: VALID, categories: ['ACTOR'] });
    expect(body).not.toHaveProperty('weightKg');
    expect(body).not.toHaveProperty('skillsDetailed');
  });
});
