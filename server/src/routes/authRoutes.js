import express from 'express';
import {
  getCurrentUser,
  loginUser,
  logoutUser,
  registerUser,
} from '../controllers/authController.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.post('/register', registerUser);
router.post('/login', loginUser);
router.post('/logout', protect, logoutUser);
router.get('/me', protect, getCurrentUser);

router.get('/customer/test', protect, authorizeRoles('CUSTOMER'), (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Customer route access granted',
    data: { user: req.user },
  });
});

router.get('/admin/test', protect, authorizeRoles('ADMIN'), (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Admin route access granted',
    data: { user: req.user },
  });
});

export default router;
