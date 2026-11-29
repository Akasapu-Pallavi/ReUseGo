import { getRoleHomePath } from './roleRoutes.js';

export const publicNavigationItems = [
  { label: 'Home', to: '/' },
  { label: 'How it works', to: '/how-it-works' },
  { label: 'Pricing', to: '/pricing' },
];

const roleNavigationItems = {
  CUSTOMER: [
    { label: 'Dashboard', to: getRoleHomePath('CUSTOMER') },
    { label: 'Pickups', to: '/pickups' },
    { label: 'Categories', to: '/categories' },
    { label: 'Addresses', to: '/addresses' },
    { label: 'Profile', to: '/profile' },
  ],
  COLLECTOR: [
    { label: 'Dashboard', to: getRoleHomePath('COLLECTOR') },
    { label: 'Requests', to: '/collector/requests' },
    { label: 'Active', to: '/collector/active-pickup' },
    { label: 'History', to: '/collector/history' },
    { label: 'Earnings', to: '/collector/earnings' },
    { label: 'Profile', to: '/collector/profile' },
  ],
  RECYCLING_CENTER: [
    { label: 'Dashboard', to: getRoleHomePath('RECYCLING_CENTER') },
    { label: 'Available waste', to: '/recycling-center/pickups' },
    { label: 'Inventory', to: '/recycling-center/inventory' },
    { label: 'Profile', to: '/recycling-center/profile' },
  ],
  ADMIN: [
    { label: 'Overview', to: getRoleHomePath('ADMIN') },
    { label: 'Collectors', to: '/admin/collectors' },
    { label: 'Matching', to: '/admin/matching' },
    { label: 'Recycling centers', to: '/admin/recycling-centers' },
  ],
};

export const getRoleNavigationItems = (role) =>
  Object.hasOwn(roleNavigationItems, role) ? roleNavigationItems[role] : [];
