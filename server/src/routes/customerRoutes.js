import express from 'express';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';
import {
  cancelMyPickup,
  changePassword,
  createAddress,
  createPickup,
  deleteAddress,
  getDashboard,
  getMyPickup,
  getProfile,
  listAddresses,
  listMyPickups,
  listWasteCategories,
  setDefaultAddress,
  updateAddress,
  updateProfile,
} from '../controllers/customerController.js';

const router = express.Router();

router.use(protect, authorizeRoles('CUSTOMER'));

router.get('/dashboard', getDashboard);
router.get('/profile', getProfile);
router.patch('/profile', updateProfile);
router.patch('/profile/password', changePassword);

router.get('/addresses', listAddresses);
router.post('/addresses', createAddress);
router.patch('/addresses/:id', updateAddress);
router.patch('/addresses/:id/default', setDefaultAddress);
router.delete('/addresses/:id', deleteAddress);

router.get('/categories', listWasteCategories);
router.post('/pickups', createPickup);
router.get('/pickups/my', listMyPickups);
router.get('/pickups/:id', getMyPickup);
router.patch('/pickups/:id/cancel', cancelMyPickup);

export default router;
