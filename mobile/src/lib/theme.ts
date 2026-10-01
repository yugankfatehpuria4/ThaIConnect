export const colors = {
  brand: '#C8102E',
  brandDark: '#9E0B23',
  brandSoft: '#FDECEC',
  bg: '#F7F5F4',
  surface: '#FFFFFF',
  text: '#1B1B1F',
  muted: '#6B6B76',
  border: '#E7E3E1',
  success: '#1E8E5A',
  successSoft: '#E6F5EE',
  warning: '#A86A12',
  warningSoft: '#FFF4E0',
  neutralSoft: '#EFEDEC',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

export const radius = { sm: 8, md: 12, lg: 16, pill: 999 };

export const type = {
  title: { fontSize: 26, fontWeight: '700' as const, color: colors.text },
  heading: { fontSize: 18, fontWeight: '700' as const, color: colors.text },
  body: { fontSize: 15, color: colors.text },
  label: { fontSize: 13, fontWeight: '600' as const, color: colors.muted },
  caption: { fontSize: 12, color: colors.muted },
};

export const BLOOD_GROUPS = ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'] as const;
export type BloodGroup = (typeof BLOOD_GROUPS)[number];
