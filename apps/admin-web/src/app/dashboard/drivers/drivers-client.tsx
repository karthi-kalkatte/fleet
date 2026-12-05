"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { AdminUser } from "@/lib/server/auth";
import {
  DataTable, EmptyState, ErrorBanner, Field, Modal, PageHeader, Paginator, Pill, SearchInput,
  Skeleton, StatTile, SvgIcon, inputClass, primaryButton, ghostButton, headerButton, usePagination,
} from "@/components/ui";

type Driver = {
  id: string;
  employeeCode: string;
  licenseNumber: string;
  licenseExpiry: string;
  emergencyContact: string | null;
  address: string | null;
  status: "ACTIVE" | "INACTIVE" | "SUSPENDED";
  createdAt: string;
  user: {
    id: string;
    name: string;
    phone: string;
    status: string;
  };
};

type DriverForm = {
  name: string;
  phone: string;
  employeeCode: string;
  licenseNumber: string;
  licenseExpiry: string;
  emergencyContact: string;
  address: string;
  status: Driver["status"];
};

const emptyForm: DriverForm = {
  name: "",
  phone: "",
  employeeCode: "",
  licenseNumber: "",
  licenseExpiry: "",
  emergencyContact: "",
  address: "",
  status: "ACTIVE",
};

function getErrorMessage(body: unknown): string {
  if (body && typeof body === "object" && "message" in body) {
    const message = (body as { message: unknown }).message;
    return Array.isArray(message) ? message.join(", ") : String(message);
  }

  return "Something went wrong. Please try again.";
}

async function apiRequest(path: string, method = "GET", body?: unknown) {
  const response = await fetch(`/api/backend/${path}`, {
    method,
    cache: "no-store",
    ...(body !== undefined
      ? {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });

  const result = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(getErrorMessage(result));
  }

  return result;
}



export default function DriversClient({ user }: { user: AdminUser }) {
  const router = useRouter();
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Driver | null>(null);
  const [form, setForm] = useState<DriverForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const loadDrivers = useCallback(async () => {
    setError("");

    try {
      const result = await apiRequest("drivers");
      const rows = Array.isArray(result) ? result : result?.data;

      if (!Array.isArray(rows)) {
        throw new Error("Unexpected response from the drivers API.");
      }

      setDrivers(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load drivers.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    void Promise.resolve().then(() => {
      if (!cancelled) void loadDrivers();
    });

    return () => {
      cancelled = true;
    };
  }, [loadDrivers]);

  const filteredDrivers = useMemo(() => {
    const query = search.trim().toLowerCase();

    return drivers.filter((driver) => {
      const matchesStatus = filter === "ALL" || driver.status === filter;

      const matchesSearch =
        !query ||
        [
          driver.user.name,
          driver.user.phone,
          driver.employeeCode,
          driver.licenseNumber,
        ].some((value) => value.toLowerCase().includes(query));

      return matchesStatus && matchesSearch;
    });
  }, [drivers, search, filter]);
  const driverPage = usePagination(filteredDrivers, 25);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setFormError("");
    setModalOpen(true);
  }

  function openEdit(driver: Driver) {
    setEditing(driver);
    setForm({
      name: driver.user.name,
      phone: driver.user.phone,
      employeeCode: driver.employeeCode,
      licenseNumber: driver.licenseNumber,
      licenseExpiry: driver.licenseExpiry.slice(0, 10),
      emergencyContact: driver.emergencyContact || "",
      address: driver.address || "",
      status: driver.status,
    });
    setFormError("");
    setModalOpen(true);
  }

  function updateField<K extends keyof DriverForm>(
    field: K,
    value: DriverForm[K],
  ) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function saveDriver(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");

    if (!/^[6-9]\d{9}$/.test(form.phone)) {
      setFormError("Enter a valid 10-digit Indian mobile number.");
      return;
    }

    if (
      !form.licenseExpiry ||
      form.licenseExpiry < new Date().toISOString().slice(0, 10)
    ) {
      setFormError("Licence expiry must be today or a future date.");
      return;
    }

    setSaving(true);

    try {
      const payload = {
        name: form.name.trim(),
        phone: form.phone.trim(),
        employeeCode: form.employeeCode.trim(),
        licenseNumber: form.licenseNumber.trim(),
        licenseExpiry: new Date(
          `${form.licenseExpiry}T00:00:00.000Z`,
        ).toISOString(),
        emergencyContact: form.emergencyContact.trim() || undefined,
        address: form.address.trim() || undefined,
        ...(editing ? { status: form.status } : {}),
      };

      if (editing) {
        await apiRequest(`drivers/${editing.id}`, "PATCH", payload);
      } else {
        await apiRequest("drivers", "POST", payload);
      }

      setModalOpen(false);
      await loadDrivers();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Unable to save driver.",
      );
    } finally {
      setSaving(false);
    }
  }

  const activeCount = drivers.filter(
    (driver) => driver.status === "ACTIVE",
  ).length;
  const inactiveCount = drivers.filter(
    (driver) => driver.status === "INACTIVE",
  ).length;
  const suspendedCount = drivers.filter(
    (driver) => driver.status === "SUSPENDED",
  ).length;

  const driverIcon = <SvgIcon paths={["M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2", "M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8", "M20 8v6", "M23 11h-6"]} />;

  return (
    <section className="ft-page-enter mx-auto max-w-[1500px] space-y-6 px-4 py-6 sm:px-7 lg:px-8">
      <PageHeader
        eyebrow="Fleet operations"
        title="Driver management"
        description="Your people, their credentials and fleet assignments in one place."
        icon={driverIcon}
        action={
          <button onClick={openCreate} className={headerButton}>
            + Add driver
          </button>
        }
      />

      <ErrorBanner message={error} onRetry={() => void loadDrivers()} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="Total drivers"
          value={drivers.length}
          hint="Registered in your fleet"
          icon={<SvgIcon paths={["M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2", "M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8", "M22 21v-2a4 4 0 0 0-3-3.9", "M16 3.1a4 4 0 0 1 0 7.8"]} />}
        />
        <StatTile
          label="Active drivers"
          value={activeCount}
          tone="green"
          hint="Available driver profiles"
          icon={<SvgIcon paths={["M20 6 9 17l-5-5"]} />}
        />
        <StatTile
          label="Inactive drivers"
          value={inactiveCount}
          tone="violet"
          hint="Currently not active"
          icon={<SvgIcon paths={["M20 21a8 8 0 0 0-16 0", "M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8"]} />}
        />
        <StatTile
          label="Suspended"
          value={suspendedCount}
          tone="amber"
          hint="Require administrator review"
          icon={<SvgIcon paths={["M12 9v4", "M12 17h.01", "M10.3 3.9 2.4 17.5A2 2 0 0 0 4.1 20h15.8a2 2 0 0 0 1.7-2.5L13.7 3.9a2 2 0 0 0-3.4 0z"]} />}
        />
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4 sm:p-5">
          <div>
            <h2 className="font-bold text-slate-900">Driver directory</h2>
            <p className="mt-0.5 text-xs text-slate-400">Search and manage registered drivers</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Name, phone, employee code…"
              className="w-full sm:w-[300px]"
            />
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            >
              <option value="ALL">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
              <option value="SUSPENDED">Suspended</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="space-y-3 p-6">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-14" />)}</div>
        ) : filteredDrivers.length === 0 ? (
          <EmptyState
            title={drivers.length === 0 ? "Driver directory is empty" : "No matching drivers"}
            hint={drivers.length === 0 ? "Add your first driver to start building your fleet team." : "Try another search term or change the status filter."}
            action={drivers.length === 0 ? <button onClick={openCreate} className={primaryButton}>+ Add first driver</button> : undefined}
            icon={<SvgIcon paths={["M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2", "M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8"]} size={22} />}
          />
        ) : (
          <DataTable head={["Driver", "Employee ID", "Licence", "Expiry", "Status", ""]}>
            {driverPage.slice.map((driver) => {
              const expiry = new Date(driver.licenseExpiry);
              const daysUntilExpiry = Math.ceil((expiry.getTime() - new Date().setHours(0, 0, 0, 0)) / 86400000);
              const expiryWarning = daysUntilExpiry <= 30;
              const initials = driver.user.name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join("").toUpperCase();
              return (
                <tr key={driver.id} onClick={() => router.push(`/dashboard/drivers/${driver.id}`)} className="cursor-pointer transition hover:bg-blue-50/40">
                  <td className="px-5 py-4 sm:pl-6">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-100 to-indigo-100 text-xs font-bold text-blue-700 ring-1 ring-blue-200/60">
                        {initials || "DR"}
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900">{driver.user.name}</p>
                        <p className="mt-0.5 text-xs text-slate-400">{driver.user.phone}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-4">
                    <span className="rounded-lg bg-slate-100 px-2 py-1 font-mono text-xs font-semibold text-slate-600">{driver.employeeCode}</span>
                  </td>
                  <td className="px-5 py-4 font-medium text-slate-700">{driver.licenseNumber}</td>
                  <td className="px-5 py-4">
                    <p className={`text-xs font-semibold ${expiryWarning ? "text-amber-700" : "text-slate-600"}`}>
                      {expiry.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
                    </p>
                    {expiryWarning && (
                      <p className="mt-0.5 text-[10px] font-medium text-amber-500">{daysUntilExpiry < 0 ? "Expired" : `${daysUntilExpiry}d remaining`}</p>
                    )}
                  </td>
                  <td className="px-5 py-4">
                    <Pill
                      tone={driver.status === "ACTIVE" ? "green" : driver.status === "SUSPENDED" ? "red" : "slate"}
                      dot
                    >
                      {driver.status}
                    </Pill>
                  </td>
                  <td className="px-5 py-4 sm:pr-6">
                    <div className="flex justify-end gap-2 whitespace-nowrap">
                      <button
                        onClick={(e) => { e.stopPropagation(); openEdit(driver); }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-slate-300 hover:bg-slate-50"
                      >
                        Edit
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </DataTable>
        )}

        <Paginator page={driverPage.page} totalPages={driverPage.totalPages} total={driverPage.total} pageSize={25} onPage={driverPage.setPage} />
      </div>

      {modalOpen && (
        <Modal
          wide
          title={editing ? "Edit driver profile" : "Add a new driver"}
          subtitle="Driver identity, contact and licence information"
          onClose={() => setModalOpen(false)}
          icon={<SvgIcon paths={editing ? ["M12 20h9", "M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z"] : ["M20 21a8 8 0 0 0-16 0", "M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8"]} />}
          footer={
            <>
              <button type="button" onClick={() => setModalOpen(false)} className={ghostButton}>Cancel</button>
              <button type="submit" form="driver-form" disabled={saving} className={primaryButton}>
                {saving ? "Saving…" : editing ? "Save changes" : "Create driver"}
              </button>
            </>
          }
        >
          <form id="driver-form" onSubmit={saveDriver} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name *">
                <input required maxLength={100} value={form.name} onChange={(e) => updateField("name", e.target.value)} className={inputClass} />
              </Field>
              <Field label="Mobile number *">
                <input required inputMode="numeric" pattern="[6-9][0-9]{9}" maxLength={10} value={form.phone} onChange={(e) => updateField("phone", e.target.value)} className={inputClass} />
              </Field>
              <Field label="Employee code *">
                <input required maxLength={50} value={form.employeeCode} onChange={(e) => updateField("employeeCode", e.target.value)} className={inputClass} />
              </Field>
              <Field label="Licence number *">
                <input required maxLength={50} value={form.licenseNumber} onChange={(e) => updateField("licenseNumber", e.target.value)} className={inputClass} />
              </Field>
              <Field label="Licence expiry *">
                <input required type="date" value={form.licenseExpiry} onChange={(e) => updateField("licenseExpiry", e.target.value)} className={inputClass} />
              </Field>
              <Field label="Emergency contact">
                <input maxLength={20} value={form.emergencyContact} onChange={(e) => updateField("emergencyContact", e.target.value)} className={inputClass} />
              </Field>
              {editing && (
                <Field label="Driver status">
                  <select value={form.status} onChange={(e) => updateField("status", e.target.value as Driver["status"])} className={inputClass}>
                    <option value="ACTIVE">Active</option>
                    <option value="INACTIVE">Inactive</option>
                    <option value="SUSPENDED">Suspended</option>
                  </select>
                </Field>
              )}
              <Field label="Address" className="sm:col-span-2">
                <textarea rows={3} maxLength={500} value={form.address} onChange={(e) => updateField("address", e.target.value)} className={inputClass} />
              </Field>
            </div>
            <ErrorBanner message={formError} />
          </form>
        </Modal>
      )}
    </section>
  );
}
