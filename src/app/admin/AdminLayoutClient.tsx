"use client";

import { ReactNode } from "react";
import { AdminContextProvider } from "@/context/AdminContext";
import AdminGate from "@/components/AdminGate";

// UI-only now — the parent layout.tsx (Server Component) already verified
// the session and role server-side before this ever renders.
export default function AdminLayoutClient({ children }: { children: ReactNode }) {
  return (
    <AdminContextProvider>
      <AdminGate>
        <div className="min-h-screen bg-gray-100">{children}</div>
      </AdminGate>
    </AdminContextProvider>
  );
}