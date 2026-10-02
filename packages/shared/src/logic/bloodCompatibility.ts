import type { BloodGroup } from '../types';

// Which recipients each donor group can give red cells to.
// The backend uses this to decide matches; apps only use it for display.
export const DONOR_TO_RECIPIENTS: Readonly<Record<BloodGroup, readonly BloodGroup[]>> = {
  'O-': ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'],
  'O+': ['O+', 'A+', 'B+', 'AB+'],
  'A-': ['A-', 'A+', 'AB-', 'AB+'],
  'A+': ['A+', 'AB+'],
  'B-': ['B-', 'B+', 'AB-', 'AB+'],
  'B+': ['B+', 'AB+'],
  'AB-': ['AB-', 'AB+'],
  'AB+': ['AB+'],
};

export function isCompatible(donorBloodGroup: BloodGroup, patientBloodGroup: BloodGroup): boolean {
  return DONOR_TO_RECIPIENTS[donorBloodGroup]?.includes(patientBloodGroup) ?? false;
}
