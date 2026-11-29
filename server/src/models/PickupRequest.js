import mongoose from 'mongoose';

const pickupRequestSchema = new mongoose.Schema(
  {
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    collector: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    assignedAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'WasteCategory',
      required: true,
    },
    address: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Address',
      required: true,
    },
    addressSnapshot: {
      fullName: String,
      phone: String,
      label: String,
      addressLine: String,
      city: String,
      state: String,
      postalCode: String,
      country: String,
      latitude: Number,
      longitude: Number,
    },
    estimatedWeight: {
      type: Number,
      default: 0,
    },
    actualWeight: {
      type: Number,
      default: null,
    },
    estimatedValue: {
      type: Number,
      default: 0,
    },
    finalValue: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: ['PENDING', 'MATCHING', 'ACCEPTED', 'ON_THE_WAY', 'ARRIVED', 'COLLECTING', 'COMPLETED', 'CANCELLED'],
      default: 'PENDING',
    },
    preferredDateTime: {
      type: Date,
      default: null,
    },
    preferredTimeSlot: {
      type: String,
      enum: ['MORNING', 'AFTERNOON', 'EVENING'],
      default: 'MORNING',
    },
    statusHistory: [
      {
        status: {
          type: String,
          enum: ['PENDING', 'MATCHING', 'ACCEPTED', 'ON_THE_WAY', 'ARRIVED', 'COLLECTING', 'COMPLETED', 'CANCELLED'],
          required: true,
        },
        note: { type: String, default: '' },
        changedAt: { type: Date, default: Date.now },
      },
    ],
    notes: {
      type: String,
      default: '',
    },
    imageUrl: {
      type: String,
      default: '',
    },
    aiPrediction: {
      category: { type: String, default: '' },
      confidence: { type: Number, default: 0 },
      instructions: { type: String, default: '' },
    },
  },
  {
    timestamps: true,
  }
);

const PickupRequest = mongoose.model('PickupRequest', pickupRequestSchema);

export default PickupRequest;
