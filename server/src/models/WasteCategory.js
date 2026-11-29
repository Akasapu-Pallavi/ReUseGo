import mongoose from 'mongoose';

const wasteCategorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    description: {
      type: String,
      default: '',
    },
    unit: {
      type: String,
      default: 'kg',
    },
    basePrice: {
      type: Number,
      required: true,
      min: 0,
    },
    minQuantity: {
      type: Number,
      default: 0,
    },
    maxQuantity: {
      type: Number,
      default: 100,
    },
    recyclingInstructions: {
      type: String,
      default: '',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

const WasteCategory = mongoose.model('WasteCategory', wasteCategorySchema);

export default WasteCategory;
