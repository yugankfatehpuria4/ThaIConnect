export const BLOOD_GROUPS = ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'] as const;
export type BloodGroup = (typeof BLOOD_GROUPS)[number];

export function isBloodGroup(value: unknown): value is BloodGroup {
  return typeof value === 'string' && (BLOOD_GROUPS as readonly string[]).includes(value);
}

export const ROLES = ['patient', 'donor', 'admin'] as const;
export type Role = (typeof ROLES)[number];

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}

export const AVAILABILITY = ['Available', 'Maybe', 'Offline'] as const;
export type Availability = (typeof AVAILABILITY)[number];

export type SosStatus = 'active' | 'resolved' | 'expired' | 'dispatched' | 'completed' | 'cancelled';
export type SosRequestType = 'sos' | 'direct';

// Event names the backend emits over Socket.IO.
export const SOCKET_EVENTS = {
  SOS_ALERT: 'sos-alert', // to a donor: new SOS or direct request
  SOS_ACCEPTED: 'sos-accepted', // to the patient: a donor accepted
  SOS_STATUS: 'sos-status', // to everyone on an SOS: it was completed or cancelled
  DONOR_LOCATION: 'donor-location', // to the patient: where the accepted donor is now
  DONATION_RECORDED: 'donation-recorded', // to the donor: the patient confirmed the donation
} as const;

// One signed-in device or browser, as listed by GET /auth/sessions.
export interface SessionInfo {
  id: string;
  client: 'web' | 'desktop' | 'mobile';
  userAgent: string | null;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  current: boolean;
}

export interface SessionUser {
  id: string;
  name: string;
  role: Role;
  email?: string;
  phone?: string;
  bloodGroup?: BloodGroup;
  avail?: Availability;
  lastDonated?: string;
  hasLocation?: boolean;
}

export interface SosAlertPayload {
  sosId: string;
  bloodGroup: BloodGroup;
  hospital?: string;
  location?: { type: 'Point'; coordinates: [number, number] };
  patientName?: string;
  contactPhone?: string;
  patientAge?: number;
  emergencyReason?: string;
  isGuest?: boolean;
  requestType: SosRequestType;
  note?: string | null;
}

export interface SosAcceptedPayload {
  donorId: string;
  donorName: string;
  donorPhone?: string;
  hospital?: string;
}
