import mongoose, { Schema, Document } from 'mongoose';

export interface ISOSAlert extends Document {
  patientId?: mongoose.Types.ObjectId | null;
  bloodGroup: string;
  location: {
    type: string;
    coordinates: number[];
  };
  hospital?: string;
  status: 'active' | 'resolved' | 'expired' | 'dispatched' | 'completed' | 'cancelled';
  donorsNotified?: mongoose.Types.ObjectId[];
  whatsappSent?: boolean;
  hospitalNotified?: boolean;
  responders: {
    donorId: mongoose.Types.ObjectId;
    response: 'accepted' | 'rejected';
    respondedAt: Date;
  }[];
  acceptedDonor?: mongoose.Types.ObjectId;
  targetedDonor?: mongoose.Types.ObjectId;
  patientName?: string;
  contactPhone?: string;
  patientAge?: number;
  emergencyReason?: string;
  isGuest?: boolean;
  requestType: 'sos' | 'direct';
  escalated?: boolean;
  escalateAt?: Date;
  deliveryLogs: {
    channel: 'socket' | 'email' | 'push' | 'whatsapp' | 'sms';
    recipientUserId?: mongoose.Types.ObjectId;
    recipientEmail?: string;
    event: string;
    status: 'sent' | 'failed' | 'skipped';
    reason?: string;
    createdAt: Date;
  }[];
  expiresAt: Date;
  donorLocation?: { lat: number; lng: number; accuracy?: number; updatedAt: Date };
  completedAt?: Date;
  cancelledAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const sosSchema: Schema = new Schema(
  {
    patientId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: false, default: null },
    bloodGroup: { type: String, required: true },
    location: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], required: true }
    },
    hospital: { type: String },
    patientName: { type: String },
    contactPhone: { type: String },
    patientAge: { type: Number },
    emergencyReason: { type: String },
    isGuest: { type: Boolean, default: false },
    status: { type: String, enum: ['active', 'resolved', 'expired', 'dispatched', 'completed', 'cancelled'], default: 'active' },
    donorsNotified: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    whatsappSent: { type: Boolean, default: false },
    hospitalNotified: { type: Boolean, default: false },
    responders: [
      {
        donorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        response: { type: String, enum: ['accepted', 'rejected'] },
        respondedAt: { type: Date, default: Date.now }
      }
    ],
    acceptedDonor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    targetedDonor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    requestType: { type: String, enum: ['sos', 'direct'], default: 'sos' },
    // Persistent auto-escalation: a background sweeper escalates active alerts
    // once escalateAt passes. Stored in the DB so a restart never loses one.
    escalated: { type: Boolean, default: false },
    escalateAt: { type: Date },
    deliveryLogs: [
      {
        channel: { type: String, enum: ['socket', 'email', 'push', 'whatsapp', 'sms'], required: true },
        recipientUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        recipientEmail: { type: String },
        event: { type: String, required: true },
        status: { type: String, enum: ['sent', 'failed', 'skipped'], required: true },
        reason: { type: String },
        createdAt: { type: Date, default: Date.now },
      }
    ],
    // The accepted donor's latest position while they travel to the hospital.
    // Only the patient who raised the SOS can see it, and it is cleared when the
    // SOS ends.
    donorLocation: {
      lat: { type: Number },
      lng: { type: Number },
      accuracy: { type: Number },
      updatedAt: { type: Date },
    },
    completedAt: { type: Date },
    cancelledAt: { type: Date },
    expiresAt: { type: Date, default: () => new Date(Date.now() + 10 * 60 * 1000) }, // 10 minutes
  },
  { timestamps: true }
);

sosSchema.index({ location: '2dsphere' });
// Patient history lookups (SOSAlert.find({ patientId, status })).
sosSchema.index({ patientId: 1, status: 1 });
// Used by the escalation sweeper to find un-escalated / expiring active alerts.
sosSchema.index({ status: 1, expiresAt: 1 });
sosSchema.index({ status: 1, escalated: 1, escalateAt: 1 });

export default mongoose.model<ISOSAlert>('SOSAlert', sosSchema);
