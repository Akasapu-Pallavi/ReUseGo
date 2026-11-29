import mongoose from 'mongoose';

const recyclingCenterSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    businessName: {
      type: String,
      required: true,
      trim: true,
    },
    city: { type: String, default: '', trim: true },
    state: { type: String, default: '', trim: true },
    operatingHours: { type: String, default: '', trim: true },
    verificationStatus: {
      type: String,
      enum: ['PENDING', 'APPROVED', 'REJECTED'],
      default: 'PENDING',
    },
    acceptedMaterials: [{ type: String }],
    location: {
      lat: { type: Number, min: -90, max: 90 },
      lng: { type: Number, min: -180, max: 180 },
    },
    address: {
      type: String,
      default: '',
    },
    capacity: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

recyclingCenterSchema.index({ verificationStatus: 1, user: 1 });

const RecyclingCenter = mongoose.model('RecyclingCenter', recyclingCenterSchema);

export default RecyclingCenter;
