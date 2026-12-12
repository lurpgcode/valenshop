import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { StoreProvider } from './context/StoreContext';
import { StorefrontPage } from './pages/StorefrontPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { ToastContainer } from './components/Toast';
import { SECURITY_CONFIG, isAuthorizedAdminDevice } from './config/securityConfig';

const ProtectedAdminRoute: React.FC = () => {
  if (SECURITY_CONFIG.disableAdminPanel) {
    return <Navigate to="/" replace />;
  }
  if (!isAuthorizedAdminDevice()) {
    return <Navigate to="/" replace />;
  }
  return <AdminDashboardPage />;
};

export const App: React.FC = () => {
  return (
    <StoreProvider>
      <BrowserRouter>
        <Routes>
          {/* Enlace 1: Catálogo Público de Valen Shop */}
          <Route path="/" element={<StorefrontPage />} />
          <Route path="/tienda" element={<StorefrontPage />} />

          {/* Ruta /admin bloqueada públicamente -> redirige silenciosamente a la tienda */}
          <Route path="/admin" element={<Navigate to="/" replace />} />
          <Route path="/admin/*" element={<Navigate to="/" replace />} />

          {/* Enlace 2: Ruta secreta privada + verificación de dispositivo autorizado */}
          <Route path={SECURITY_CONFIG.adminSecretPath} element={<ProtectedAdminRoute />} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <ToastContainer />
      </BrowserRouter>
    </StoreProvider>
  );
};

export default App;
