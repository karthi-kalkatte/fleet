import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/server/auth";
import MaintenanceClient from "./maintenance-client";

async function ProtectedMaintenance() {
  const user = await getCurrentAdmin();
  if (!user) redirect("/login");
  if (user.role !== "SUPER_ADMIN" && user.role !== "MANAGER") {
    redirect("/dashboard");
  }
  return <MaintenanceClient />;
}

export default function MaintenancePage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-slate-50">
          <p className="text-sm text-slate-500">Loading maintenance...</p>
        </main>
      }
    >
      <ProtectedMaintenance />
    </Suspense>
  );
}
