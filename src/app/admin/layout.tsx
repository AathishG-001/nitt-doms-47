import { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getServerSession, isServerAdmin } from "@/lib/serverSession";
import AdminLayoutClient from "./AdminLayoutClient";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const session = await getServerSession();

  if (!session) {
    redirect("/login");
  }

  const admin = await isServerAdmin(session);
  if (!admin) {
    redirect("/unauthorized");
  }

  return <AdminLayoutClient>{children}</AdminLayoutClient>;
}