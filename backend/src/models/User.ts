import mongoose, { Schema, Document } from 'mongoose';

export interface ITransfusion {
  date: Date;
  hb: number;
  units: number;
  hospital: string;
}

export interface IPushToken {
  token: string;
  platform: 'ios' | 'android';
  updatedAt: Date;
}

export interface IUser extends Document {
  name: string;
  email?: string;
  phone?: string;
  password?: string;
  role: 'patient' | 'donor' | 'admin';
  bloodGroup?: string;
  age?: number;
  location?: {
    type: string;
    coordinates: number[];
  };
  distance?: number;
  lastDonated?: Date;
  donationsCount?: number;
  score?: number;
  initials?: string;
  avail?: 'Available' | 'Maybe' | 'Offline';
  transfusions?: ITransfusion[];
  pushTokens?: IPushToken[];
  failedLoginAttempts?: number;
  lockUntil?: Date | null;
  passwordChangedAt?: Date;
}

const TransfusionSchema = new Schema(
  {
    date: { type: Date, required: true },
    hb: { type: Number, required: true },
    units: { type: Number, required: true, default: 2 },
    hospital: { type: String, required: true },
  },
  { _id: false }
);

// Expo push tokens for the donor mobile app. A user may be signed in on more
// than one device, so this is a list; stale tokens are pruned when Expo reports
// DeviceNotRegistered (see services/push.ts).
const PushTokenSchema = new Schema(
  {
    token: { type: String, required: true },
    platform: { type: String, enum: ['ios', 'android'], required: true },
    updatedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const UserSchema: Schema = new Schema(
  {
    name: { type: String, required: true },
    email: { type: String, trim: true, lowercase: true, sparse: true, unique: true },
    phone: { type: String },
    password: { type: String },
    role: { type: String, enum: ['patient', 'donor', 'admin'], required: true },
    bloodGroup: { type: String, enum: ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'] },
    age: { type: Number, min: 1, max: 120 },
    // No default coordinates: a user without a real location must NOT be placed
    // at a fake point (previously central Delhi), which would wrongly match them
    // in $near SOS queries. Location is set only when the user actually provides it.
    location: {
      type: { type: String, enum: ['Point'] },
      coordinates: { type: [Number] },
    },
    distance: { type: Number, default: 0 },
    lastDonated: { type: Date },
    donationsCount: { type: Number, default: 0 },
    score: { type: Number, default: 0 },
    initials: { type: String },
    avail: { type: String, enum: ['Available', 'Maybe', 'Offline'], default: 'Available' },
    transfusions: { type: [TransfusionSchema], default: [] },
    // select:false keeps device tokens out of every generic user query/response.
    pushTokens: { type: [PushTokenSchema], default: [], select: false },
    // Account lockout: 5 wrong passwords in a row lock sign-in for 15 minutes.
    failedLoginAttempts: { type: Number, default: 0, select: false },
    lockUntil: { type: Date, default: null, select: false },
    passwordChangedAt: { type: Date },
  },
  { timestamps: true }
);

// Sparse 2dsphere index: users without a location are simply excluded from geo
// queries instead of appearing at a fake default point.
UserSchema.index({ location: '2dsphere' });

export default mongoose.model<IUser>('User', UserSchema);
