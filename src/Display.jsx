import React from "react";
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from "react-router-dom";
import CustomersHome from "./customers/pages/CustomersHome";
import Checkout from "./customers/pages/Checkout";
import CollectionsPage from "./customers/pages/CollectionsPage";
import OrderDetails from "./customers/pages/OrderDetails";
import PaymentCallback from "./customers/pages/PaymentCallback";

const LegacyCustomerRedirect = () => {
  const location = useLocation();
  const nextPath = location.pathname.replace(/^\/customer/, "") || "/";
  return <Navigate to={`${nextPath}${location.search}${location.hash}`} replace />;
};

const Display = () => {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<CustomersHome />} />
        <Route path="/about" element={<CustomersHome />} />
        <Route path="/collections" element={<CollectionsPage />} />
        <Route path="/cart" element={<Checkout />} />
        <Route path="/checkout" element={<Checkout />} />
        <Route path="/order" element={<OrderDetails />} />
        <Route path="/payment-callback" element={<PaymentCallback />} />

        {/* Legacy routes to avoid breaking existing links */}
        <Route path="/customer/*" element={<LegacyCustomerRedirect />} />
        <Route path="/customers/*" element={<Navigate to="/" replace />} />
        <Route path="/welcome" element={<Navigate to="/" replace />} />
        <Route path="/login" element={<Navigate to="/" replace />} />
        <Route path="/store" element={<Navigate to="/" replace />} />
        <Route path="/store-set-up" element={<Navigate to="/" replace />} />
        <Route path="/my-store" element={<Navigate to="/" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
  )
}

export default Display
