const roleHomePaths = {
  CUSTOMER: '/dashboard',
  COLLECTOR: '/collector/dashboard',
  RECYCLING_CENTER: '/recycling-center/dashboard',
  ADMIN: '/admin',
};

export const getRoleHomePath = (role) => Object.hasOwn(roleHomePaths, role) ? roleHomePaths[role] : null;

export const isRoleAllowed = (role, allowedRoles = []) =>
  allowedRoles.length === 0 || allowedRoles.includes(role);
