import { RegisterMediaInput } from '../shared/dto/media';
import { PORTFOLIO_SLOTS, portfolioUploadFields } from './setup-portfolio';

describe('the setup portfolio slots', () => {
  it('are the four photos the design draws, in order, with their shot types', () => {
    expect(PORTFOLIO_SLOTS.map((slot) => slot.shotType)).toEqual(['HEADSHOT', 'FULL_BODY', 'THREE_QUARTER', 'NATURAL']);
  });

  it('make only the natural headshot the main photo', () => {
    expect(PORTFOLIO_SLOTS.filter((slot) => slot.primary).map((slot) => slot.shotType)).toEqual(['HEADSHOT']);
  });

  it('send fields the media register takes', () => {
    for (const slot of PORTFOLIO_SLOTS) {
      const body = {
        key: 'talents/u1/photo.jpg',
        kind: 'IMAGE',
        ...portfolioUploadFields(slot, '2026-05-01T00:00:00.000Z'),
      };
      expect(RegisterMediaInput.safeParse(body).success).toBe(true);
    }
  });
});
