// The WhatsApp/SMS texts sent during an SOS. Kept short, and they never
// include medical details or anyone's phone number.

const APP_URL = (process.env.PUBLIC_APP_URL || 'http://localhost:3010').replace(/\/$/, '');

// e.g. "9 Oct, 3:45 pm", always in Indian time.
export function formatTime(date: Date): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

export function firstName(name: unknown): string {
  return String(name || '').trim().split(/\s+/)[0] || 'A donor';
}

type SosInfo = { bloodGroup: string; hospital?: string; createdAt: Date };

export function sosAlertForDonor(sos: SosInfo, distanceKm: number | null): string {
  const where = distanceKm !== null ? ` (about ${distanceKm.toFixed(1)} km from you)` : '';
  return [
    '🚨 ThalAI Connect emergency',
    `${sos.bloodGroup} blood is needed at ${sos.hospital || 'a nearby hospital'}${where}.`,
    `Requested: ${formatTime(sos.createdAt)}`,
    `Please open the app to accept or decline: ${APP_URL}/dashboard/donor/sos-alerts`,
  ].join('\n');
}

export function directRequestForDonor(sos: SosInfo): string {
  return [
    '🩸 ThalAI Connect: a patient has asked you directly for help.',
    `${sos.bloodGroup} blood at ${sos.hospital || 'a nearby hospital'}.`,
    `Requested: ${formatTime(sos.createdAt)}`,
    `Respond in the app: ${APP_URL}/dashboard/donor/sos-alerts`,
  ].join('\n');
}

export function sosSentToPatient(sos: SosInfo, donorCount: number): string {
  return [
    '✅ ThalAI Connect: your SOS has been sent.',
    `Blood group: ${sos.bloodGroup} · Hospital: ${sos.hospital || 'not specified'}`,
    `Sent at ${formatTime(sos.createdAt)} to ${donorCount} nearby donor${donorCount === 1 ? '' : 's'}.`,
    "We'll message you as soon as a donor accepts.",
  ].join('\n');
}

export function requestSentToPatient(sos: SosInfo, donorName: unknown): string {
  return [
    `✅ ThalAI Connect: your request was sent to ${firstName(donorName)}.`,
    `Blood group: ${sos.bloodGroup} · Hospital: ${sos.hospital || 'not specified'}`,
    `Sent at ${formatTime(sos.createdAt)}. We'll message you when they reply.`,
  ].join('\n');
}

export function donorAcceptedToPatient(sos: SosInfo, donorName: unknown, acceptedAt: Date): string {
  return [
    `🩸 ThalAI Connect: ${firstName(donorName)} has accepted your SOS.`,
    `Accepted at ${formatTime(acceptedAt)} for ${sos.bloodGroup} at ${sos.hospital || 'your hospital'}.`,
    `Follow their progress in the app: ${APP_URL}/dashboard/patient/sos-history`,
  ].join('\n');
}

export function acceptConfirmedToDonor(sos: SosInfo, acceptedAt: Date): string {
  return [
    `✅ ThalAI Connect: you're confirmed for this donation.`,
    `${sos.bloodGroup} blood at ${sos.hospital || 'the hospital'}.`,
    `Confirmed at ${formatTime(acceptedAt)}. Thank you for saving a life!`,
  ].join('\n');
}

export function sosExpiredToPatient(sos: SosInfo, hospitalAlerted: boolean): string {
  return [
    '⏰ ThalAI Connect: no donor accepted your SOS in time.',
    `Blood group: ${sos.bloodGroup} · Sent at ${formatTime(sos.createdAt)}.`,
    hospitalAlerted ? 'The hospital has been alerted.' : 'Please send a new SOS or contact your hospital.',
  ].join('\n');
}
