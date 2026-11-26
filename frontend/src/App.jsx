import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { SelectionProvider } from './context/SelectionContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import AdminLayout from './layouts/AdminLayout.jsx';
import CustomerLayout from './layouts/CustomerLayout.jsx';
import AdminDashboardPage from './pages/admin/AdminDashboardPage.jsx';
import AdminLoginPage from './pages/admin/AdminLoginPage.jsx';
import AvailabilityManagePage from './pages/admin/AvailabilityManagePage.jsx';
import BrandManagePage from './pages/admin/BrandManagePage.jsx';
import CaseTypeManagePage from './pages/admin/CaseTypeManagePage.jsx';
import DesignManagePage from './pages/admin/DesignManagePage.jsx';
import FeaturedManagePage from './pages/admin/FeaturedManagePage.jsx';
import LiveViewPage from './pages/admin/LiveViewPage.jsx';
import ModelManagePage from './pages/admin/ModelManagePage.jsx';
import BrandSelectPage from './pages/customer/BrandSelectPage.jsx';
import CaseTypeSelectPage from './pages/customer/CaseTypeSelectPage.jsx';
import DesignBrowsePage from './pages/customer/DesignBrowsePage.jsx';
import DesignDetailPage from './pages/customer/DesignDetailPage.jsx';
import HomePage from './pages/customer/HomePage.jsx';
import ModelSelectPage from './pages/customer/ModelSelectPage.jsx';
import SummaryPage from './pages/customer/SummaryPage.jsx';

function RequireAdminAuth({ children }) {
  const { isAuthenticated, isChecking } = useAuth();
  const location = useLocation();

  if (isChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <Loader2 className="h-8 w-8 animate-spin text-brand-600" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/admin/login" state={{ from: location }} replace />;
  }

  return children;
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <SelectionProvider>
            <Routes>
              {/* Customer Tablet Kiosk UI */}
              <Route path="/" element={<CustomerLayout />}>
                <Route index element={<HomePage />} />
                <Route path="brands" element={<BrandSelectPage />} />
                <Route path="models" element={<ModelSelectPage />} />
                <Route path="case-types" element={<CaseTypeSelectPage />} />
                <Route path="designs" element={<DesignBrowsePage />} />
                <Route path="designs/:identifier" element={<DesignDetailPage />} />
                <Route path="summary" element={<SummaryPage />} />
              </Route>

              {/* Staff Admin Counter */}
              <Route path="/admin/login" element={<AdminLoginPage />} />
              <Route
                path="/admin"
                element={
                  <RequireAdminAuth>
                    <AdminLayout />
                  </RequireAdminAuth>
                }
              >
                <Route index element={<AdminDashboardPage />} />
                <Route path="live" element={<LiveViewPage />} />
                <Route path="brands" element={<BrandManagePage />} />
                <Route path="models" element={<ModelManagePage />} />
                <Route path="case-types" element={<CaseTypeManagePage />} />
                <Route path="availability" element={<AvailabilityManagePage />} />
                <Route path="designs" element={<DesignManagePage />} />
                <Route path="featured" element={<FeaturedManagePage />} />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </SelectionProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
