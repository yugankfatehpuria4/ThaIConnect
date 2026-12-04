import { z } from 'zod';
import { AVAILABILITY, BLOOD_GROUPS } from '../types';
import { normalizePhone } from '../logic/phone';

// Blank form fields arrive as '' or null; treat them as "not provided".
const blankAsMissing = (v: unknown) => (v === '' || v === null ? undefined : v);

// Optional mobile number, stored as +91XXXXXXXXXX. A typed-in number must be real.
const optionalPhone = z.preprocess(
  blankAsMissing,
  z
    .string()
    .optional()
    .transform((v, ctx) => {
      if (v === undefined) return undefined;
      const phone = normalizePhone(v);
      if (!phone) {
        ctx.addIssue({ code: 'custom', message: 'Enter a valid mobile number, e.g. 98765 43210' });
        return z.NEVER;
      }
      return phone;
    }),
);

// The backend validates every request with these. Apps can reuse them to show
// form errors early, but the server check is the one that counts.

// Applies to new passwords only (sign-up and password change); existing
// accounts can still sign in with an older, weaker password.
export const PasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters')
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), 'Password must contain at least one letter and one number');

export const RegisterSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  phone: optionalPhone,
  password: PasswordSchema,
  role: z.enum(['patient', 'donor']), // nobody can sign up as admin
  bloodGroup: z.enum(BLOOD_GROUPS).optional(),
  age: z.preprocess(
    (v) => (v === '' || v === undefined || v === null ? undefined : Number(v)),
    z.number().int().min(1).max(120).optional(),
  ),
});
export type RegisterInput = z.infer<typeof RegisterSchema>;

export const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});
export type LoginInput = z.infer<typeof LoginSchema>;

export const ChangePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required').max(128),
    newPassword: PasswordSchema,
  })
  .refine((v) => v.currentPassword !== v.newPassword, {
    message: 'New password must be different from the current one',
    path: ['newPassword'],
  });
export type ChangePasswordInput = z.infer<typeof ChangePasswordSchema>;

// Reject impossible medical values instead of storing them.
export const TimelineEntrySchema = z.object({
  hb: z.coerce.number().min(1).max(25), // g/dL
  units: z.coerce.number().int().min(1).max(10),
  hospital: z.string().trim().min(1).max(200),
  // The day of the transfusion; defaults to today. Can't be in the future.
  date: z
    .string()
    .optional()
    .refine((s) => s === undefined || (!Number.isNaN(new Date(s).getTime()) && new Date(s).getTime() <= Date.now() + 24 * 60 * 60 * 1000), 'Enter a valid date that is not in the future'),
});

export const AppointmentInputSchema = z.object({
  date: z.string().refine((s) => !Number.isNaN(new Date(s).getTime()), 'A valid date is required'),
  time: z.string().trim().max(20).optional(),
  type: z.enum(['transfusion', 'checkup', 'consultation']),
  hospital: z.string().trim().min(1).max(200),
  doctor: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(1000).optional(),
});

export const LocationSchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});

export const PushTokenSchema = z.object({
  token: z.string().regex(/^Expo(nent)?PushToken\[[^\]]+\]$/, 'Invalid Expo push token'),
  platform: z.enum(['ios', 'android']),
});

export const PushTokenRemoveSchema = z.object({
  token: z.string().min(1, 'token is required').max(300),
});

export const ProfileUpdateSchema = z
  .object({
    bloodGroup: z.enum(BLOOD_GROUPS).optional(),
    avail: z.enum(AVAILABILITY).optional(),
    phone: optionalPhone,
    name: z.string().min(2).max(100).optional(),
    age: z.preprocess(
      (v) => (v === '' || v === undefined || v === null ? undefined : Number(v)),
      z.number().int().min(1).max(120).optional(),
    ),
  })
  .refine((v) => Object.keys(v).length > 0, 'No profile fields provided');

export const SosCreateSchema = z.object({
  // Left out → the backend uses the patient's own blood group.
  bloodGroup: z.preprocess(blankAsMissing, z.enum(BLOOD_GROUPS).optional()),
  hospital: z.preprocess(blankAsMissing, z.string().trim().max(200).optional()),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  patientName: z.preprocess(blankAsMissing, z.string().trim().min(2).max(100).optional()),
  phone: optionalPhone,
  patientAge: z.preprocess(
    (v) => (v === '' || v === undefined ? undefined : Number(v)),
    z.number().int().min(1).max(120).optional()
  ),
  emergencyReason: z.preprocess(blankAsMissing, z.string().trim().max(500).optional()),
  isGuest: z.boolean().optional(),
});

export const SosPublicCreateSchema = z.object({
  patientName: z.string().trim().min(2, 'Patient name is required (at least 2 characters)').max(100),
  phone: optionalPhone.refine((v) => !!v, 'A valid mobile number is required for donors and hospitals to contact you'),
  bloodGroup: z.enum(BLOOD_GROUPS, { message: 'Blood group required' }),
  hospital: z.string().trim().min(2, 'Hospital name or destination is required').max(200),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  patientAge: z.preprocess(
    (v) => (v === '' || v === undefined ? undefined : Number(v)),
    z.number().int().min(1).max(120).optional()
  ),
  emergencyReason: z.preprocess(blankAsMissing, z.string().trim().max(500).optional()),
});

export const ChatMessageSchema = z.object({
  message: z.string().trim().min(1, 'message is required').max(2000, 'Message is too long'),
  apiKey: z.preprocess(blankAsMissing, z.string().trim().optional()),
  model: z.preprocess(blankAsMissing, z.string().trim().optional()),
});

// Fields an admin may edit on a user. Unknown fields are dropped.
export const AdminUserUpdateSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    email: z.string().email().optional(),
    role: z.enum(['patient', 'donor', 'admin']).optional(),
    bloodGroup: z.enum(BLOOD_GROUPS).optional(),
    avail: z.enum(AVAILABILITY).optional(),
    lastDonated: z.coerce.date().optional(),
    donationsCount: z.coerce.number().int().min(0).max(1000).optional(),
    score: z.coerce.number().min(0).max(100).optional(),
    initials: z.string().trim().max(4).optional(),
    location: z
      .object({
        type: z.literal('Point'),
        coordinates: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]), // [lng, lat]
      })
      .optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'No allowed fields provided for update');

// Blank form fields arrive as '' or null; treat them as "not provided" so the
// AI service can apply its own defaults (or say the field is required).
const optionalNumber = (min: number, max: number) =>
  z.preprocess(blankAsMissing, z.coerce.number().min(min).max(max).optional());

// CBC values sent for an ML prediction. Only types and sensible ranges are
// checked here; the AI service decides which fields are required.
export const PredictionInputSchema = z.object({
  age: optionalNumber(0, 120),
  gender: z.string().trim().max(20).optional(),
  hemoglobin: optionalNumber(0, 25),
  rbc: optionalNumber(0, 15),
  mcv: optionalNumber(0, 200),
  mch: optionalNumber(0, 100),
  mchc: optionalNumber(0, 100),
  rdw: optionalNumber(0, 60),
  hct: optionalNumber(0, 100),
  platelets: optionalNumber(0, 2000),
  ferritin: optionalNumber(0, 20000),
  wbc: optionalNumber(0, 500),
  lymp: optionalNumber(0, 100),
  neutp: optionalNumber(0, 100),
  lymn: optionalNumber(0, 100),
  neutn: optionalNumber(0, 100),
  pdw: optionalNumber(0, 100),
  pct: optionalNumber(0, 10),
  tlc: optionalNumber(0, 500),
  avg_cycle_days: optionalNumber(1, 365),
});

// A position update from the donor travelling to the hospital.
export const DonorLocationSchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  accuracy: z.coerce.number().min(0).max(100000).optional(),
});
