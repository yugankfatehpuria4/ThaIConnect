import { acceptConfirmedToDonor, donorAcceptedToPatient, formatTime, sosAlertForDonor, sosSentToPatient } from '../services/sosMessages';
import { sendPhoneMessage } from '../services/notify';

const sos = { bloodGroup: 'B+', hospital: 'SMS Hospital', createdAt: new Date('2026-10-09T10:15:00Z') };

describe('SOS WhatsApp/SMS messages', () => {
  it('shows times in Indian time', () => {
    expect(formatTime(sos.createdAt)).toMatch(/9 Oct.*3:45\s?pm/i); // 10:15 UTC = 15:45 IST
  });

  it('tells the donor what, where, how far and when', () => {
    const text = sosAlertForDonor(sos, 2.34);
    expect(text).toContain('B+');
    expect(text).toContain('SMS Hospital');
    expect(text).toContain('2.3 km');
    expect(text).toMatch(/3:45\s?pm/i);
  });

  it('confirms to the patient how many donors were alerted', () => {
    expect(sosSentToPatient(sos, 4)).toContain('4 nearby donors');
    expect(sosSentToPatient(sos, 1)).toContain('1 nearby donor.');
  });

  it('confirms the acceptance to both sides with the time', () => {
    const at = new Date('2026-10-09T10:22:00Z');
    expect(donorAcceptedToPatient(sos, 'Rahul Verma', at)).toMatch(/Rahul has accepted.*3:52\s?pm/is);
    expect(acceptConfirmedToDonor(sos, at)).toMatch(/Confirmed at 9 Oct, 3:52\s?pm/i);
  });

  it('never puts a phone number in a message', () => {
    const all = [sosAlertForDonor(sos, 1), sosSentToPatient(sos, 2), donorAcceptedToPatient(sos, 'Rahul', new Date()), acceptConfirmedToDonor(sos, new Date())].join('\n');
    expect(all).not.toMatch(/\+?\d{10,}/);
  });
});

describe('sending without Twilio configured', () => {
  it('skips (and says why) instead of failing', async () => {
    const result = await sendPhoneMessage('98765 43210', 'hello');
    expect(result).toEqual({ channel: 'whatsapp', status: 'skipped', reason: 'Twilio not configured' });
  });

  it('skips when the user has no valid number', async () => {
    expect((await sendPhoneMessage(undefined, 'hi')).reason).toBe('no valid phone number');
    expect((await sendPhoneMessage('123', 'hi')).reason).toBe('no valid phone number');
  });
});
