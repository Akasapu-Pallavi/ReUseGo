import { lazy, Suspense } from 'react';
import { Routes, Route } from 'react-router-dom';
import Navbar from './components/Navbar';
import ProtectedRoute from './components/ProtectedRoute';
import DashboardPage from './pages/DashboardPage';
import AdminDashboardPage from './pages/AdminDashboardPage';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import HowItWorksPage from './pages/HowItWorksPage';
import PricingPage from './pages/PricingPage';
import NotFoundPage from './pages/NotFoundPage';
import CustomerProfilePage from './pages/CustomerProfilePage';
import CustomerAddressesPage from './pages/CustomerAddressesPage';
import WasteCategoriesPage from './pages/WasteCategoriesPage';
import CreatePickupPage from './pages/CreatePickupPage';
import PickupHistoryPage from './pages/PickupHistoryPage';
import PickupDetailsPage from './pages/PickupDetailsPage';
import CollectorDashboardPage from './pages/CollectorDashboardPage';
import CollectorProfilePage from './pages/CollectorProfilePage';
import CollectorRequestsPage from './pages/CollectorRequestsPage';
import CollectorActivePickupPage from './pages/CollectorActivePickupPage';
import CollectorHistoryPage from './pages/CollectorHistoryPage';
import CollectorEarningsPage from './pages/CollectorEarningsPage';
import NotificationsPage from './pages/NotificationsPage';
import AdminCollectorsPage from './pages/AdminCollectorsPage';
import RecyclingCenterDashboardPage from './pages/RecyclingCenterDashboardPage';
import RecyclingCenterPickupsPage from './pages/RecyclingCenterPickupsPage';
import RecyclingCenterInventoryPage from './pages/RecyclingCenterInventoryPage';
import RecyclingCenterProfilePage from './pages/RecyclingCenterProfilePage';
import AdminRecyclingCentersPage from './pages/AdminRecyclingCentersPage';

const AdminMatchingPage = lazy(() => import('./pages/AdminMatchingPage'));

function App() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Navbar />
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/how-it-works" element={<HowItWorksPage />} />
        <Route path="/pricing" element={<PricingPage />} />

        <Route
          path="/dashboard"
          element={
            <ProtectedRoute allowedRoles={['CUSTOMER']}>
              <DashboardPage />
            </ProtectedRoute>
          }
        />

        <Route path="/profile" element={<ProtectedRoute allowedRoles={['CUSTOMER']}><CustomerProfilePage /></ProtectedRoute>} />
        <Route path="/addresses" element={<ProtectedRoute allowedRoles={['CUSTOMER']}><CustomerAddressesPage /></ProtectedRoute>} />
        <Route path="/categories" element={<ProtectedRoute allowedRoles={['CUSTOMER']}><WasteCategoriesPage /></ProtectedRoute>} />
        <Route path="/pickups/new" element={<ProtectedRoute allowedRoles={['CUSTOMER']}><CreatePickupPage /></ProtectedRoute>} />
        <Route path="/pickups" element={<ProtectedRoute allowedRoles={['CUSTOMER']}><PickupHistoryPage /></ProtectedRoute>} />
        <Route path="/pickups/:id" element={<ProtectedRoute allowedRoles={['CUSTOMER']}><PickupDetailsPage /></ProtectedRoute>} />

        <Route path="/collector/dashboard" element={<ProtectedRoute allowedRoles={['COLLECTOR']}><CollectorDashboardPage /></ProtectedRoute>} />
        <Route path="/collector/profile" element={<ProtectedRoute allowedRoles={['COLLECTOR']}><CollectorProfilePage /></ProtectedRoute>} />
        <Route path="/collector/requests" element={<ProtectedRoute allowedRoles={['COLLECTOR']}><CollectorRequestsPage /></ProtectedRoute>} />
        <Route path="/collector/active-pickup" element={<ProtectedRoute allowedRoles={['COLLECTOR']}><CollectorActivePickupPage /></ProtectedRoute>} />
        <Route path="/collector/history" element={<ProtectedRoute allowedRoles={['COLLECTOR']}><CollectorHistoryPage /></ProtectedRoute>} />
        <Route path="/collector/earnings" element={<ProtectedRoute allowedRoles={['COLLECTOR']}><CollectorEarningsPage /></ProtectedRoute>} />

        <Route path="/recycling-center/dashboard" element={<ProtectedRoute allowedRoles={['RECYCLING_CENTER']}><RecyclingCenterDashboardPage /></ProtectedRoute>} />
        <Route path="/recycling-center/pickups" element={<ProtectedRoute allowedRoles={['RECYCLING_CENTER']}><RecyclingCenterPickupsPage /></ProtectedRoute>} />
        <Route path="/recycling-center/inventory" element={<ProtectedRoute allowedRoles={['RECYCLING_CENTER']}><RecyclingCenterInventoryPage /></ProtectedRoute>} />
        <Route path="/recycling-center/profile" element={<ProtectedRoute allowedRoles={['RECYCLING_CENTER']}><RecyclingCenterProfilePage /></ProtectedRoute>} />

        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <AdminDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route path="/admin/collectors" element={<ProtectedRoute allowedRoles={['ADMIN']}><AdminCollectorsPage /></ProtectedRoute>} />
        <Route path="/admin/matching" element={<ProtectedRoute allowedRoles={['ADMIN']}><Suspense fallback={<div className="mx-auto max-w-7xl px-5 py-12 text-slate-300" role="status">Loading matching map...</div>}><AdminMatchingPage /></Suspense></ProtectedRoute>} />
        <Route path="/admin/recycling-centers" element={<ProtectedRoute allowedRoles={['ADMIN']}><AdminRecyclingCentersPage /></ProtectedRoute>} />
        <Route path="/notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </div>
  );
}

export default App;
