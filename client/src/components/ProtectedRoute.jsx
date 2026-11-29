import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import { getRoleHomePath, isRoleAllowed } from '../utils/roleRoutes';

export default function ProtectedRoute({ children, allowedRoles = [] }) {
  const { user, loading, isAuthenticated } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-slate-300">
        Loading your session...
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (!isRoleAllowed(user.role, allowedRoles)) {
    return <Navigate to={getRoleHomePath(user.role) || '/login'} replace />;
  }

  return children;
}
