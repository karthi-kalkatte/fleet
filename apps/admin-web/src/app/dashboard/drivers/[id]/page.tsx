import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/server/auth";
import DriverDetailsClient from "./driver-details-client";

async function ProtectedDriverDetails() {
  const user = await getCurrentAdmin();

  if (!user) redirect("/login");
  if (user.role !== "SUPER_ADMIN" && user.role !== "MANAGER") {
    redirect("/dashboard");
  }

  return <DriverDetailsClient />;
}

export default function DriverDetailsPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-slate-50">
          <p className="text-sm text-slate-500">Loading driver details...</p>
        </main>
      }
    >
      <ProtectedDriverDetails />
    </Suspense>
  );
}
