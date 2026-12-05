import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/server/auth";
import CustomerDetailsClient from "./customer-details-client";

async function ProtectedCustomerDetails({ id }: { id: string }) {
  const user = await getCurrentAdmin();
  if (!user) redirect("/login");
  return <CustomerDetailsClient customerId={id} />;
}

export default async function CustomerDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense fallback={<main className="flex min-h-screen items-center justify-center bg-slate-50"><p className="text-sm text-slate-500">Loading customer…</p></main>}>
      <ProtectedCustomerDetails id={id} />
    </Suspense>
  );
}
