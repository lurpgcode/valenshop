import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { StoreProvider } from './context/StoreContext';
import { StorefrontPage } from './pages/StorefrontPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { ToastContainer } from './components/Toast';

export const App: React.FC = () => {
  return (
    <StoreProvider>
      <BrowserRouter>
        <Routes>
          {/* Enlace 1: Tienda y Catálogo para Clientas */}
          <Route path="/" element={<StorefrontPage />} />
          <Route path="/tienda" element={<StorefrontPage />} />

          {/* Enlace 2: Panel Privado de Carga y Administración */}
          <Route path="/admin" element={<AdminDashboardPage />} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <ToastContainer />
      </BrowserRouter>
    </StoreProvider>
  );
};

export default App;
