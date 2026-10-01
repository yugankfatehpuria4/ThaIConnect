import { isExpoPushToken, sendPushToUsers } from '../services/push';

jest.mock('../models/User', () => ({
  find: jest.fn(),
  updateMany: jest.fn(),
}));

const UserMock = require('../models/User');

// Makes User.find(...).select(...).lean().exec() resolve to `users`.
function mockUsers(users: object[]) {
  UserMock.find.mockReturnValue({
    select: () => ({ lean: () => ({ exec: jest.fn().mockResolvedValue(users) }) }),
  });
}

function mockExpoResponse(tickets: object[], ok = true) {
  (global as any).fetch = jest.fn().mockResolvedValue({
    ok,
    status: ok ? 200 : 500,
    json: jest.fn().mockResolvedValue({ data: tickets }),
  });
}

describe('push service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    UserMock.updateMany.mockReturnValue({ exec: jest.fn().mockResolvedValue({}) });
  });

  it('recognises Expo push tokens', () => {
    expect(isExpoPushToken('ExponentPushToken[xyz]')).toBe(true);
    expect(isExpoPushToken('ExpoPushToken[xyz]')).toBe(true);
    expect(isExpoPushToken('fcm-raw-token')).toBe(false);
    expect(isExpoPushToken(undefined)).toBe(false);
  });

  it('sends one message per device and reports per-user results', async () => {
    mockUsers([
      { _id: 'a', pushTokens: [{ token: 'ExponentPushToken[a1]' }, { token: 'ExponentPushToken[a2]' }] },
      { _id: 'b', pushTokens: [] },
    ]);
    mockExpoResponse([{ status: 'ok', id: '1' }, { status: 'ok', id: '2' }]);

    const results = await sendPushToUsers(['a', 'b'], {
      title: 'SOS', body: 'B+ needed', data: { sosId: 's1' }, channelId: 'sos', categoryId: 'sos',
    });

    const sent = JSON.parse((global as any).fetch.mock.calls[0][1].body);
    expect(sent).toHaveLength(2);
    expect(sent[0]).toMatchObject({ to: 'ExponentPushToken[a1]', channelId: 'sos', categoryId: 'sos', priority: 'high' });
    expect(results).toEqual([
      { userId: 'a', status: 'sent' },
      { userId: 'b', status: 'skipped', reason: 'no registered device' },
    ]);
  });

  it('prunes tokens Expo reports as DeviceNotRegistered', async () => {
    mockUsers([{ _id: 'a', pushTokens: [{ token: 'ExponentPushToken[dead]' }] }]);
    mockExpoResponse([{ status: 'error', message: 'gone', details: { error: 'DeviceNotRegistered' } }]);

    const results = await sendPushToUsers(['a'], { title: 't', body: 'b' });

    expect(results).toEqual([{ userId: 'a', status: 'failed', reason: 'DeviceNotRegistered' }]);
    expect(UserMock.updateMany).toHaveBeenCalledWith(
      { 'pushTokens.token': { $in: ['ExponentPushToken[dead]'] } },
      { $pull: { pushTokens: { token: { $in: ['ExponentPushToken[dead]'] } } } },
    );
  });

  it('never throws when Expo is unreachable', async () => {
    mockUsers([{ _id: 'a', pushTokens: [{ token: 'ExponentPushToken[a1]' }] }]);
    (global as any).fetch = jest.fn().mockRejectedValue(new Error('network down'));

    const results = await sendPushToUsers(['a'], { title: 't', body: 'b' });
    expect(results).toEqual([{ userId: 'a', status: 'failed', reason: 'network down' }]);
  });
});
