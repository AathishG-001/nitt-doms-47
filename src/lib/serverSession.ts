// src/lib/serverSession.ts
// SERVER-ONLY. Use inside Server Components (layouts/pages) and Route
// Handlers. This is the real authorization check — middleware only does a
// cheap UX redirect, this is what actually decides access.

import "server-only";
import { cookies } from "next/headers";
import { adminAuth, adminDb } from "@/lib/firebaseAdmin";

export interface ServerSessionUser {
  uid: string;
  email: string | null;
  roll: string | null;
  role: string | null;
}

export async function getServerSession(): Promise<ServerSessionUser | null> {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("session")?.value;

  if (!sessionCookie) return null;

  try {
    const decoded = await adminAuth.verifySessionCookie(sessionCookie, true);

    const email = decoded.email ?? null;
    const roll = email && email.endsWith("@nitt.edu") ? email.split("@")[0] : null;

    return {
      uid: decoded.uid,
      email,
      roll,
      role: (decoded.role as string | undefined) ?? null,
    };
  } catch {
    return null;
  }
}

export async function isServerAdmin(session: ServerSessionUser | null): Promise<boolean> {
  if (!session || !session.roll) return false;
  const snap = await adminDb.collection("students").doc(session.roll).get();
  return snap.exists && snap.data()?.role === "admin";
}