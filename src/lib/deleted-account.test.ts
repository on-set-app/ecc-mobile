import { isDeletedAccountName, nameDeletedApplicant } from './deleted-account';
import { firstName } from './applicant-notes';

const talent = { id: 't1', displayName: 'Omar Said' };

describe('nameDeletedApplicant', () => {
  it('leaves a live account alone', () => {
    const app = { id: 'a1', talent };
    expect(nameDeletedApplicant(app, 'Deleted account')).toBe(app);
    expect(nameDeletedApplicant({ id: 'a2', talent: null }, 'Deleted account').talent).toBeNull();
  });

  it('names a deleted account, before and after the erase', () => {
    const held = nameDeletedApplicant({ id: 'a1', talent: { ...talent, accountDeleted: true } }, 'Deleted account');
    expect(held.talent?.displayName).toBe('Deleted account');
    const erased = nameDeletedApplicant({ id: 'a1', talent: { id: 't1', displayName: '', accountDeleted: true } }, 'حساب محذوف');
    expect(erased.talent?.displayName).toBe('حساب محذوف');
  });

  it('keeps the label whole in firstName', () => {
    nameDeletedApplicant({ id: 'a1', talent: { ...talent, accountDeleted: true } }, 'Deleted account');
    expect(isDeletedAccountName('Deleted account')).toBe(true);
    expect(firstName('Deleted account')).toBe('Deleted account');
    expect(firstName('Omar Said')).toBe('Omar');
  });
});
