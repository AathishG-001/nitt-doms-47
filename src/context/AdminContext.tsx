"use client";

import { createContext, useContext, useState, ReactNode } from "react";
import type { User } from "firebase/auth";

// --------------------------------------
// Admin Context Shape
// --------------------------------------

interface AdminContextType {
  adminName: string | null;
  adminRole: string | null;
  isAdmin: boolean;
  isLoading: boolean;
  firebaseUser: User | null;
  setAdminData: (data: Partial<AdminContextType>) => void;
}

// --------------------------------------
// Default Values (SAFE fallbacks)
// --------------------------------------

const AdminContext = createContext<AdminContextType>({
  adminName: null,
  adminRole: null,
  isAdmin: false,
  isLoading: true,
  firebaseUser: null,
  setAdminData: () => {},
});

// --------------------------------------
// Provider Component
// --------------------------------------

export function AdminContextProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AdminContextType>({
    adminName: null,
    adminRole: null,
    isAdmin: false,
    isLoading: true,
    firebaseUser: null,
    setAdminData: () => {},
  });

  // Merge new values into the context
  const setAdminData = (data: Partial<AdminContextType>) => {
    setState((prev) => ({
      ...prev,
      ...data,
    }));
  };

  return (
    <AdminContext.Provider value={{ ...state, setAdminData }}>
      {children}
    </AdminContext.Provider>
  );
}

// --------------------------------------
// Hook to access admin context easily
// --------------------------------------

export function useAdmin() {
  return useContext(AdminContext);
}
