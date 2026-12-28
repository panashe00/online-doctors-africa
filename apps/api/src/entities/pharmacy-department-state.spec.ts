import { transitionPharmacyDepartment } from './pharmacy-department-state';

describe('pharmacy department verification status', () => {
  it('moves from none to pending and to a reviewed status', () => {
    expect(transitionPharmacyDepartment('none', 'submit')).toBe('pending');
    expect(transitionPharmacyDepartment('pending', 'approve')).toBe('approved');
    expect(transitionPharmacyDepartment('pending', 'reject')).toBe('rejected');
  });

  it('rejects direct approval or unsupported transitions', () => {
    expect(() => transitionPharmacyDepartment('none', 'approve')).toThrow('Illegal pharmacy verification transition');
    expect(() => transitionPharmacyDepartment('approved', 'approve')).toThrow('Illegal pharmacy verification transition');
  });
});
