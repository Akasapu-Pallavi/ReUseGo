import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import Collector from '../models/Collector.js';
import User from '../models/User.js';

const approveCollector = async () => {
  if (process.env.NODE_ENV === 'production') {
    console.error('Collector CLI approval is disabled in production.');
    process.exitCode = 1;
    return;
  }

  const args = process.argv.slice(2);
  const emailIndex = args.indexOf('--email');
  const email = emailIndex >= 0 ? args[emailIndex + 1]?.trim().toLowerCase() : '';
  if (!email) {
    console.error('Usage: npm run collector:approve -- --email collector@example.com');
    process.exitCode = 1;
    return;
  }

  if (!(await connectDB())) {
    process.exitCode = 1;
    return;
  }

  try {
    const user = await User.findOne({ email }).select('_id email role');
    if (!user || user.role !== 'COLLECTOR') {
      console.error('No collector account found for that email.');
      process.exitCode = 1;
      return;
    }

    const collector = await Collector.findOneAndUpdate(
      { user: user._id },
      { $set: { verificationStatus: 'APPROVED' }, $setOnInsert: { user: user._id, availability: false } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
    console.log(`Collector ${user.email} approved. Availability remains ${collector.availability ? 'AVAILABLE' : 'UNAVAILABLE'}.`);
  } finally {
    await mongoose.disconnect();
  }
};

approveCollector().catch(async (error) => {
  console.error('Collector approval failed:', error.message);
  process.exitCode = 1;
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
});
