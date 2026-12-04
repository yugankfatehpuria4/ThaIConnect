import type { HbPoint } from './types';

// SAMPLE values, not a real patient. They only pre-fill the editable form and
// fill gaps when an uploaded report is missing a field.
export const patientProfile = {
  age: 24,
  gender: 'Female' as 'Male' | 'Female',
  bloodGroup: 'B+',
  lastTransfusion: '2026-04-01',
  avgCycleDays: 21,
  currentHb: 8.9,
  previousHb: 10.2,
  daysBetweenReadings: 21,
  platelets: 168,
  ferritin: 1200,
  rbc: 4.1,
  mcv: 82,
  mch: 27,
  mchc: 32,
  rdw: 13.5,
  facility: 'AIIMS Delhi',
  city: 'New Delhi',
};

export const hbData: HbPoint[] = [
  { date: 'Jan 10', level: 10.4, type: 'actual' },
  { date: 'Jan 31', level: 10.1, type: 'actual' },
  { date: 'Feb 21', level: 9.7, type: 'actual' },
  { date: 'Mar 14', level: 9.3, type: 'actual' },
  { date: 'Apr 04', level: 8.9, type: 'actual' },
  { date: 'Apr 25', level: 8.4, type: 'predicted' },
  { date: 'May 16', level: 8.1, type: 'predicted' },
];

// Donor candidates are fetched live from the backend (see the component below).
