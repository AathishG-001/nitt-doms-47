cat > src/lib/authClient.ts << 'EOF'
"use client";

import { signOut } from "firebase/auth";
import { auth } from "@/firebase";

/**
 * Use this everywhere instead of calling signOut(auth) directly — it also
 * clears the server-side session cookie.
 */
export async function logoutUser() {
  await fetch("/api/session/logout", { method: "POST" });
  await signOut(auth);
}