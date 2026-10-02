import { z } from 'zod';
import { AVAILABILITY, BLOOD_GROUPS } from '../types';

// The backend validates every request with these. Apps can reuse them to show
// form errors early, but the server check is the one that counts.

export const RegisterSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  phone: z.string().optional(),
  password: z.string().min(8).max(128),
  role: z.enum(['patient', 'donor']), // nobody can sign up as admin
  bloodGroup: z.enum(BLOOD_GROUPS).optional(),
});
export type RegisterInput = z.infer<typeof RegisterSchema>;

export const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});
export type LoginInput = z.infer<typeof LoginSchema>;

// Reject impossible medical values instead of storing them.
export const TimelineEntrySchema = z.object({
  hb: z.coerce.number().min(1).max(25), // g/dL
  units: z.coerce.number().int().min(1).max(10),
  hospital: z.string().trim().min(1).max(200),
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

export const ProfileUpdateSchema = z
  .object({
    bloodGroup: z.enum(BLOOD_GROUPS).optional(),
    avail: z.enum(AVAILABILITY).optional(),
    phone: z.string().trim().max(20).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'No profile fields provided');
