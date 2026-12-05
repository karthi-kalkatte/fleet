import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/server/auth";
import PayrollClient from "./payroll-client";

async function ProtectedPayroll() {
  const user = await getCurrentAdmin();
  if (!user) redirect("/login");
  if (!["SUPER_ADMIN", "MANAGER", "ACCOUNTANT"].includes(user.role)) {
    redirect("/dashboard");
  }
  return <PayrollClient role={user.role} />;
}

export default function PayrollPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-slate-50">
          <p className="text-sm text-slate-500">Loading payroll...</p>
        </main>
      }
    >
      <ProtectedPayroll />
    </Suspense>
  );
}
