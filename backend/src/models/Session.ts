import mongoose, { Schema, Document } from 'mongoose';

// One signed-in device or browser. The JWT only carries this id (`sid`); the
// server decides on every request whether the session is still active, so
// logging out or changing the password ends a session even if someone copied
// the token.
export type SessionClient = 'web' | 'desktop' | 'mobile';

export interface ISession extends Document<string> {
  _id: string;
  userId: mongoose.Types.ObjectId;
  client: SessionClient;
  createdAt: Date;
  expiresAt: Date;
  lastSeenAt: Date;
  revokedAt?: Date | null;
  userAgent?: string;
}

const SessionSchema = new Schema(
  {
    _id: { type: String, required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    client: { type: String, enum: ['web', 'desktop', 'mobile'], required: true },
    createdAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
    lastSeenAt: { type: Date, default: Date.now },
    revokedAt: { type: Date, default: null },
    userAgent: { type: String, maxlength: 300 },
  },
  { versionKey: false },
);

// "My devices" lists and "sign out everywhere else" both query by user.
SessionSchema.index({ userId: 1, revokedAt: 1 });
// MongoDB deletes a session document once it has expired.
SessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model<ISession>('Session', SessionSchema);
