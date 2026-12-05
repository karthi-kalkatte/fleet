import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/server/auth";
import VehicleDetailsClient from "./vehicle-details-client";

async function ProtectedVehicleDetails({ id }: { id: string }) {
  const user = await getCurrentAdmin();
  if (!user) redirect("/login");
  return <VehicleDetailsClient vehicleId={id} />;
}

export default async function VehicleDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense fallback={<main className="flex min-h-screen items-center justify-center bg-slate-50"><p className="text-sm text-slate-500">Loading vehicle…</p></main>}>
      <ProtectedVehicleDetails id={id} />
    </Suspense>
  );
}
