import mongoose from 'mongoose';

const collectorSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    verificationStatus: {
      type: String,
      enum: ['PENDING', 'APPROVED', 'REJECTED'],
      default: 'PENDING',
    },
    serviceArea: {
      type: String,
      default: '',
    },
    radiusKm: {
      type: Number,
      default: 10,
      min: 0.1,
      max: 250,
    },
    availability: {
      type: Boolean,
      default: false,
    },
    currentLocation: {
      lat: { type: Number, min: -90, max: 90, default: undefined },
      lng: { type: Number, min: -180, max: 180, default: undefined },
      city: { type: String, trim: true, maxlength: 100, default: '' },
      state: { type: String, trim: true, maxlength: 100, default: '' },
    },
    acceptedMaterials: [{ type: String }],
    rating: {
      type: Number,
      default: 0,
    },
    totalCompletedPickups: {
      type: Number,
      default: 0,
    },
    earnings: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

const Collector = mongoose.model('Collector', collectorSchema);

export default Collector;
