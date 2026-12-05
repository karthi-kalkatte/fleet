import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/server/auth";
import NotificationsClient from "./notifications-client";

async function ProtectedNotifications() {
  const user = await getCurrentAdmin();

  if (!user) redirect("/login");
  if (
    user.role !== "SUPER_ADMIN" &&
    user.role !== "MANAGER" &&
    user.role !== "ACCOUNTANT"
  ) {
    redirect("/dashboard");
  }

  return <NotificationsClient />;
}

export default function NotificationsPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-slate-50">
          <p className="text-sm text-slate-500">Loading notifications...</p>
        </main>
      }
    >
      <ProtectedNotifications />
    </Suspense>
  );
}
