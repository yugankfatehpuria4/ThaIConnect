import twilio from 'twilio';
import { normalizePhone } from '@thalai/shared';

// Text messages for SOS alerts. Two free-to-run options, used in this order:
//
// 1. SMS through your own Android phone with the free "SMS Gateway for
//    Android" app (sms-gate.app). Messages go out from the phone's SIM, so
//    they cost nothing beyond the SIM's normal SMS allowance.
// 2. WhatsApp / SMS through Twilio, if a Twilio account is configured.
//
// Without either, nothing is sent; the message is printed to the log, and the
// SOS still reaches people through the app and email.

// Cloud mode by default; for local mode use http://<phone-ip>:8080/message
const gatewayUrl = (process.env.SMS_GATEWAY_URL || 'https://api.sms-gate.app/3rdparty/v1/messages').trim();
const gatewayUser = (process.env.SMS_GATEWAY_USER || '').trim();
const gatewayPassword = (process.env.SMS_GATEWAY_PASSWORD || '').trim();

export function isSmsGatewayConfigured(): boolean {
  return Boolean(gatewayUser && gatewayPassword);
}

async function sendViaPhoneGateway(phone: string, message: string): Promise<PhoneMessageResult> {
  try {
    const res = await fetch(gatewayUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${Buffer.from(`${gatewayUser}:${gatewayPassword}`).toString('base64')}`,
      },
      body: JSON.stringify({ textMessage: { text: message }, phoneNumbers: [phone] }),
      signal: AbortSignal.timeout(10000),
    });
    if (res.ok) return { channel: 'sms', status: 'sent' };
    const detail = await res.text().catch(() => '');
    return { channel: 'sms', status: 'failed', reason: `gateway HTTP ${res.status} ${detail}`.trim().slice(0, 200) };
  } catch (err: any) {
    return { channel: 'sms', status: 'failed', reason: `gateway unreachable: ${err?.message || 'unknown error'}`.slice(0, 200) };
  }
}

const sid = (process.env.TWILIO_SID || '').trim();
const authToken = (process.env.TWILIO_AUTH || '').trim();
const smsFrom = (process.env.TWILIO_PHONE || '').trim();
// Twilio's shared sandbox number, unless you have your own WhatsApp sender.
const whatsappFrom = (process.env.TWILIO_WHATSAPP_FROM || '+14155238886').trim();

let client: twilio.Twilio | null = null;
if (sid && authToken) {
  try {
    client = twilio(sid, authToken);
  } catch (error) {
    console.warn('Twilio could not start; WhatsApp/SMS will only be logged.', error);
  }
}

export type PhoneMessageResult = {
  channel: 'whatsapp' | 'sms';
  status: 'sent' | 'failed' | 'skipped';
  reason?: string;
};

export function isPhoneMessagingConfigured(): boolean {
  return isSmsGatewayConfigured() || client !== null;
}

export async function sendWhatsApp(phone: string, message: string): Promise<PhoneMessageResult> {
  if (!client) {
    console.log(`[WhatsApp not configured] to ${phone}:\n${message}`);
    return { channel: 'whatsapp', status: 'skipped', reason: 'Twilio not configured' };
  }
  try {
    await client.messages.create({ body: message, from: `whatsapp:${whatsappFrom}`, to: `whatsapp:${phone}` });
    return { channel: 'whatsapp', status: 'sent' };
  } catch (err: any) {
    console.error('WhatsApp send failed:', err?.message);
    return { channel: 'whatsapp', status: 'failed', reason: String(err?.message || 'unknown error').slice(0, 200) };
  }
}

export async function sendSMS(phone: string, message: string): Promise<PhoneMessageResult> {
  if (!client || !smsFrom) {
    console.log(`[SMS not configured] to ${phone}:\n${message}`);
    return { channel: 'sms', status: 'skipped', reason: 'Twilio SMS not configured' };
  }
  try {
    await client.messages.create({ body: message, from: smsFrom, to: phone });
    return { channel: 'sms', status: 'sent' };
  } catch (err: any) {
    console.error('SMS send failed:', err?.message);
    return { channel: 'sms', status: 'failed', reason: String(err?.message || 'unknown error').slice(0, 200) };
  }
}

// Sends one text message to a user, using the phone gateway if it's set up,
// otherwise Twilio WhatsApp with SMS as a fallback.
export async function sendPhoneMessage(rawPhone: unknown, message: string): Promise<PhoneMessageResult> {
  const phone = normalizePhone(rawPhone);
  if (!phone) return { channel: 'sms', status: 'skipped', reason: 'no valid phone number' };

  if (isSmsGatewayConfigured()) return sendViaPhoneGateway(phone, message);

  const whatsapp = await sendWhatsApp(phone, message);
  if (whatsapp.status !== 'failed' || !smsFrom) return whatsapp;
  return sendSMS(phone, message);
}
