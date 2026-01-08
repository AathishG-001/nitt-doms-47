"use client";

import { ReactNode } from "react";
import { AdminContextProvider } from "@/context/AdminContext";
import AdminGate from "@/components/AdminGate";

// -------------------------------------------------------------
// Admin Layout: Wraps ALL admin routes with:
// - AdminContextProvider (global)
// - AdminGate (access control)
// -------------------------------------------------------------

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <AdminContextProvider>
      <AdminGate>
        <div className="min-h-screen bg-gray-100">
          {children}
        </div>
      </AdminGate>
    </AdminContextProvider>
  );
}
