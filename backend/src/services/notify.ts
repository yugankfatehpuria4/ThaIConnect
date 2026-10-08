import twilio from 'twilio';
import { normalizePhone } from '@thalai/shared';

// WhatsApp and SMS through Twilio. Twilio's free trial includes a WhatsApp
// sandbox, which is enough for development and demos. Without credentials
// nothing is sent; the message is printed to the log instead, and the SOS still
// reaches people through the app and email.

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
  return client !== null;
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

// Tries WhatsApp first and falls back to SMS if WhatsApp fails.
export async function sendPhoneMessage(rawPhone: unknown, message: string): Promise<PhoneMessageResult> {
  const phone = normalizePhone(rawPhone);
  if (!phone) return { channel: 'whatsapp', status: 'skipped', reason: 'no valid phone number' };

  const whatsapp = await sendWhatsApp(phone, message);
  if (whatsapp.status !== 'failed' || !smsFrom) return whatsapp;
  return sendSMS(phone, message);
}
