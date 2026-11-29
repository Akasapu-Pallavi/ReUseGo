import User from '../models/User.js';
import Collector from '../models/Collector.js';
import RecyclingCenter from '../models/RecyclingCenter.js';
import generateToken from '../utils/generateToken.js';
import {
  notifyCollectorReviewPending,
  notifyRecyclingCenterReviewPending,
} from '../services/notificationService.js';

const sanitizeUser = (user) => {
  const userObject = user.toObject ? user.toObject() : user;
  delete userObject.password;
  return userObject;
};

const allowedRoles = ['CUSTOMER', 'COLLECTOR', 'RECYCLING_CENTER'];

export const registerUser = async (req, res, next) => {
  try {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      return res.status(400).json({ success: false, message: 'Registration details must be a JSON object' });
    }
    const { name, email, password, phone, businessName, role = 'CUSTOMER' } = req.body;

    if (typeof name !== 'string' || typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Name, email and password are required',
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return res.status(400).json({
        success: false,
        message: 'A valid email is required',
      });
    }

    if (name.trim().length < 1 || name.trim().length > 100) {
      return res.status(400).json({ success: false, message: 'Name must be between 1 and 100 characters' });
    }
    if (password.length < 8 || password.length > 128) {
      return res.status(400).json({
        success: false,
        message: 'Password must be between 8 and 128 characters long',
      });
    }
    if (phone !== undefined && (typeof phone !== 'string' || phone.trim().length > 30)) {
      return res.status(400).json({ success: false, message: 'Phone must be a string of 30 characters or fewer' });
    }
    if (businessName !== undefined && (typeof businessName !== 'string' || businessName.trim().length > 120)) {
      return res.status(400).json({ success: false, message: 'Center name must be a string of 120 characters or fewer' });
    }

    if (role === 'ADMIN' || !allowedRoles.includes(role)) {
      return res.status(400).json({
        success: false,
        message: 'Public registration is not allowed for this role',
      });
    }

    const existingUser = await User.findOne({ email: normalizedEmail });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'User already exists with this email',
      });
    }

    let user;
    try {
      user = await User.create({
        name: name.trim(),
        email: normalizedEmail,
        password,
        phone: phone ? phone.trim() : '',
        role,
      });

      if (role === 'COLLECTOR') {
        await Collector.create({
          user: user._id,
          verificationStatus: 'PENDING',
          availability: false,
        });
      }
      if (role === 'RECYCLING_CENTER') {
        await RecyclingCenter.create({
          user: user._id,
          businessName: businessName?.trim() || name.trim(),
          verificationStatus: 'PENDING',
        });
      }
    } catch (error) {
      if (user?._id) {
        await Promise.all([
          Collector.deleteOne({ user: user._id }),
          RecyclingCenter.deleteOne({ user: user._id }),
          User.deleteOne({ _id: user._id }),
        ]);
      }
      if (error.code === 11000) {
        return res.status(409).json({ success: false, message: 'User already exists with this email' });
      }
      throw error;
    }

    if (role === 'COLLECTOR') await notifyCollectorReviewPending(user._id);
    if (role === 'RECYCLING_CENTER') await notifyRecyclingCenterReviewPending(user._id);

    const token = generateToken(user._id);

    return res.status(201).json({
      success: true,
      message: 'User registered successfully',
      data: {
        user: sanitizeUser(user),
        token,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const loginUser = async (req, res, next) => {
  try {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      return res.status(400).json({ success: false, message: 'Login details must be a JSON object' });
    }
    const { email, password } = req.body;

    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required',
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return res.status(400).json({ success: false, message: 'A valid email is required' });
    }
    const user = await User.findOne({ email: normalizedEmail });

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    const isMatch = await user.comparePassword(password);

    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    if (user.status !== 'ACTIVE') {
      return res.status(403).json({
        success: false,
        message: 'This account is not active',
      });
    }

    const token = generateToken(user._id);

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      data: {
        user: sanitizeUser(user),
        token,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getCurrentUser = async (req, res) => {
  res.status(200).json({
    success: true,
    data: {
      user: sanitizeUser(req.user),
    },
  });
};

export const logoutUser = async (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Logged out successfully',
  });
};
