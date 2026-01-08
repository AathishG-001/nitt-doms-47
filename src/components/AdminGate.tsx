"use client";

import { ReactNode, useEffect } from "react";
import { getAuth, onAuthStateChanged, User } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { db } from "@/firebase";
import { useAdmin } from "@/context/AdminContext";

// -------------------------------------------------------------
// Full-page Loading Screen (simple & clean)
// -------------------------------------------------------------
function LoadingScreen() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50">
      <div className="w-10 h-10 border-4 border-gray-300 border-t-gray-600 rounded-full animate-spin"></div>
      <p className="mt-4 text-gray-600">Checking admin permissions...</p>
    </div>
  );
}

// -------------------------------------------------------------
// Full-page Access Denied (Option 3 - Full Alert Panel)
// -------------------------------------------------------------
function AccessDeniedScreen() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-6">
      <div className="bg-white border border-red-200 shadow-md rounded-xl p-8 max-w-md w-full text-center">
        <div className="text-red-600 text-5xl mb-4">⛔</div>
        <h1 className="text-xl font-semibold text-gray-800 mb-2">Access Denied</h1>
        <p className="text-gray-600 mb-6">
          You do not have permission to view this page. Only administrators can
          access this section.
        </p>

        <a
          href="/dashboard"
          className="inline-block bg-red-600 text-white px-5 py-2 rounded-lg shadow hover:bg-red-700 transition"
        >
          Return to Dashboard
        </a>
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// AdminGate Component (core admin protection)
// -------------------------------------------------------------
export default function AdminGate({ children }: { children: ReactNode }) {
  const { setAdminData, isLoading, isAdmin } = useAdmin();

  useEffect(() => {
    const auth = getAuth();

    const unsubscribe = onAuthStateChanged(auth, async (user: User | null) => {
      try {
        if (!user) {
          // Not logged in → block
          setAdminData({
            isAdmin: false,
            isLoading: false,
            firebaseUser: null,
          });
          return;
        }

        // Extract roll number from email prefix (23mba001)
        const rollNumber = user.email?.split("@")[0] ?? "";

        // Fetch Firestore doc
        const ref = doc(db, "students", rollNumber);
        const snap = await getDoc(ref);

        if (!snap.exists()) {
          setAdminData({
            isAdmin: false,
            adminName: user.email ?? null,
            adminRole: null,
            isLoading: false,
            firebaseUser: user,
          });
          return;
        }

        const data = snap.data() as { role?: string; name?: string };

        // Role Check
        const isAdminUser = data.role === "admin";

        setAdminData({
          adminName: data.name ?? user.email ?? null,
          adminRole: data.role ?? null,
          isAdmin: isAdminUser,
          isLoading: false,
          firebaseUser: user,
        });
      } catch (error) {
        console.error("AdminGate error:", error);
        setAdminData({
          isAdmin: false,
          isLoading: false,
          firebaseUser: null,
        });
      }
    });

    return () => unsubscribe();
  }, [setAdminData]);

  // -------------------------------------------------------------
  // Handle loading screen
  // -------------------------------------------------------------
  if (isLoading) return <LoadingScreen />;

  // -------------------------------------------------------------
  // Handle denied access
  // -------------------------------------------------------------
  if (!isAdmin) return <AccessDeniedScreen />;

  // -------------------------------------------------------------
  // Allow admin to see the page
  // -------------------------------------------------------------
  return <>{children}</>;
}
