import { connectDB } from '../config/db.js';
import WasteCategory from '../models/WasteCategory.js';

const seedData = async () => {
  const connected = await connectDB();

  if (!connected) {
    console.error('Seed script cancelled because MongoDB is not available.');
    process.exit(1);
  }

  const categories = [
    {
      name: 'Paper',
      description: 'Clean paper and cardboard packaging.',
      unit: 'kg',
      basePrice: 20,
      minQuantity: 0.5,
      maxQuantity: 50,
      recyclingInstructions: 'Remove plastic coverings and keep dry.',
      isActive: true,
    },
    {
      name: 'Plastic',
      description: 'Plastic bottles, containers, and packaging.',
      unit: 'kg',
      basePrice: 18,
      minQuantity: 0.5,
      maxQuantity: 50,
      recyclingInstructions: 'Rinse and flatten before collection if possible.',
      isActive: true,
    },
    {
      name: 'Glass',
      description: 'Glass bottles and jars.',
      unit: 'kg',
      basePrice: 15,
      minQuantity: 0.5,
      maxQuantity: 40,
      recyclingInstructions: 'Avoid hazardous or broken glass without protection.',
      isActive: true,
    },
    {
      name: 'Metal',
      description: 'Aluminum, tin, and steel recyclables.',
      unit: 'kg',
      basePrice: 24,
      minQuantity: 0.5,
      maxQuantity: 60,
      recyclingInstructions: 'Separate by type if possible and remove non-metal attachments.',
      isActive: true,
    },
    {
      name: 'E-waste',
      description: 'Old electronics and batteries.',
      unit: 'kg',
      basePrice: 30,
      minQuantity: 0.5,
      maxQuantity: 20,
      recyclingInstructions: 'Keep devices dry and avoid mixing with general trash.',
      isActive: true,
    },
    {
      name: 'Textile',
      description: 'Clothing and fabric waste.',
      unit: 'kg',
      basePrice: 12,
      minQuantity: 0.5,
      maxQuantity: 40,
      recyclingInstructions: 'Keep them clean and separated from non-textile waste.',
      isActive: true,
    },
    {
      name: 'Cardboard',
      description: 'Reinforced boxes and packaging boards.',
      unit: 'kg',
      basePrice: 21,
      minQuantity: 0.5,
      maxQuantity: 45,
      recyclingInstructions: 'Flatten boxes and remove tape where possible.',
      isActive: true,
    },
    {
      name: 'Mixed recyclable waste',
      description: 'Mixed recyclable materials requiring sorting.',
      unit: 'kg',
      basePrice: 10,
      minQuantity: 1,
      maxQuantity: 80,
      recyclingInstructions: 'Sort material types where possible before pickup.',
      isActive: true,
    },
  ];

  for (const category of categories) {
    await WasteCategory.findOneAndUpdate(
      { name: category.name },
      category,
      { upsert: true, new: true, runValidators: true }
    );
  }

  console.log('Seed complete. Waste categories are ready.');

  process.exit(0);
};

seedData();
