import mongoose from 'mongoose';

const inventorySchema = new mongoose.Schema(
  {
    recyclingCenter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RecyclingCenter',
      required: true,
    },
    pickup: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PickupRequest',
      unique: true,
      sparse: true,
      default: undefined,
    },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'WasteCategory',
      required: true,
    },
    totalWeight: {
      type: Number,
      default: 0,
      min: 0,
    },
    receivedWeight: {
      type: Number,
      required: true,
      min: 0.0001,
    },
    recycledWeight: {
      type: Number,
      default: 0,
      min: 0,
    },
    currentStock: {
      type: Number,
      default: 0,
      min: 0,
    },
    processingStatus: {
      type: String,
      enum: ['RECEIVED', 'SORTING', 'PROCESSED', 'READY_FOR_PICKUP'],
      default: 'RECEIVED',
    },
    transactionDate: {
      type: Date,
      default: Date.now,
    },
    processedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

const Inventory = mongoose.model('Inventory', inventorySchema);

export default Inventory;
