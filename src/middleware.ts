import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getAuth } from "firebase/auth";
import { db } from "@/firebase";
import { doc, getDoc } from "firebase/firestore";

export async function middleware(req: NextRequest) {
  const auth = getAuth();
  const user = auth.currentUser;

  if (user && user.email) {
    const rollNo = user.email.split("@")[0];
    const docRef = doc(db, "students", rollNo);
    const docSnap = await getDoc(docRef);

    if (docSnap.exists() && docSnap.data().passwordChanged === false) {
      // Redirect to change-password if not updated yet
      if (!req.nextUrl.pathname.startsWith("/change-password")) {
        return NextResponse.redirect(new URL("/change-password", req.url));
      }
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/assignments/:path*", "/profile/:path*"],
};

