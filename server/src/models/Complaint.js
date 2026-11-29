import mongoose from 'mongoose';

const complaintSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    pickup: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PickupRequest',
      required: true,
    },
    category: {
      type: String,
      required: true,
      enum: ['INCORRECT_WEIGHT', 'MISCLASSIFICATION', 'COLLECTOR_BEHAVIOR', 'MISSED_PICKUP', 'PAYMENT_ISSUE', 'DAMAGED_ITEMS', 'OTHER'],
    },
    description: {
      type: String,
      required: true,
    },
    evidenceImages: [{ type: String }],
    status: {
      type: String,
      enum: ['OPEN', 'IN_REVIEW', 'RESOLVED', 'REJECTED'],
      default: 'OPEN',
    },
    adminResponse: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

const Complaint = mongoose.model('Complaint', complaintSchema);

export default Complaint;
