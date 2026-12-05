'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Card,
  ErrorBanner,
  Field,
  PageHeader,
  Skeleton,
  SvgIcon,
  inputClass,
  primaryButton,
} from '@/components/ui';

type OrgSettings = {
  name: string;
  tagline: string;
  logoUrl: string;
  targetFuelEfficiency: string;
  targetMileageLabel: string;
};

const defaults: OrgSettings = {
  name: '',
  tagline: '',
  logoUrl: '',
  targetFuelEfficiency: '5.80',
  targetMileageLabel: 'KM/L',
};

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/backend/${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const message = Array.isArray(body.message)
      ? body.message.join(', ')
      : body.message;
    throw new Error(message ?? `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export default function SettingsClient() {
  const [form, setForm] = useState<OrgSettings>(defaults);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saved, setSaved] = useState(false);

  // Logo upload state
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const data = await api<OrgSettings>('settings/organization');
      setForm({
        name: data.name ?? '',
        tagline: data.tagline ?? '',
        logoUrl: data.logoUrl ?? '',
        targetFuelEfficiency: data.targetFuelEfficiency ?? '5.80',
        targetMileageLabel: data.targetMileageLabel ?? 'KM/L',
      });
    } catch (err) {
      // 404 is fine – org settings not configured yet, use defaults
      const msg = err instanceof Error ? err.message : '';
      if (!msg.includes('404') && !msg.includes('not found')) {
        setLoadError(msg || 'Failed to load settings');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  function field(key: keyof OrgSettings) {
    return (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm((f) => ({ ...f, [key]: e.target.value }));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaveError('');
    setSaved(false);
    setSaving(true);
    try {
      await api('settings/organization', {
        method: 'PUT',
        body: JSON.stringify({
          name: form.name.trim() || null,
          tagline: form.tagline.trim() || null,
          logoUrl: form.logoUrl.trim() || null,
          targetFuelEfficiency: parseFloat(form.targetFuelEfficiency) || 5.80,
          targetMileageLabel: form.targetMileageLabel.trim() || 'KM/L',
        }),
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setSaving(false);
    }
  }

  // Upload logo file → backend returns a URL
  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/backend/settings/organization/logo', {
        method: 'POST',
        body: fd,
      });
      if (!res.ok) throw new Error(`Upload failed (${res.status})`);
      const { url } = (await res.json()) as { url: string };
      setForm((f) => ({ ...f, logoUrl: url }));
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Upload failed. Try pasting a URL instead.',
      );
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  if (loading) {
    return (
      <main className="p-6 sm:p-8">
        <PageHeader eyebrow="Settings" title="Organisation Settings" description="Branding shown in the driver app" />
        <div className="mt-6 space-y-3">
          {[1, 2, 3, 4].map((n) => (
            <Skeleton key={n} className="h-12 rounded-xl" />
          ))}
        </div>
      </main>
    );
  }

  return (
    <main className="p-6 sm:p-8">
      <PageHeader
        eyebrow="Settings"
        title="Organisation Settings"
        description="These details appear in the driver mobile app header and performance screens."
      />

      {loadError && (
        <div className="mt-4">
          <ErrorBanner message={loadError} />
        </div>
      )}

      <form onSubmit={(e) => { void handleSave(e); }} className="mt-6 space-y-6 max-w-2xl">

        {/* ── Branding ─────────────────────────────────────────────────── */}
        <Card title="App Branding" description="Name and logo shown in the driver app header">
          <div className="space-y-5 p-5 sm:p-6">

            {/* Logo */}
            <div>
              <span className="block text-sm font-medium text-slate-700 mb-2">
                Organisation Logo
              </span>
              <div className="flex items-start gap-4">
                {/* Preview */}
                <div className="flex-shrink-0 w-16 h-16 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden">
                  {form.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={form.logoUrl}
                      alt="Logo preview"
                      className="w-full h-full object-contain"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).style.display = 'none';
                      }}
                    />
                  ) : (
                    <SvgIcon
                      paths={['M3 7h12l3 4v7H3z', 'M15 7v4h3', 'M7 18a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z', 'M16 18a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z']}
                      className="text-slate-300"
                      size={28}
                    />
                  )}
                </div>

                <div className="flex-1 space-y-2">
                  {/* Upload button */}
                  <div>
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/png,image/jpeg,image/svg+xml,image/webp"
                      className="hidden"
                      onChange={(e) => { void handleLogoUpload(e); }}
                    />
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      disabled={uploading}
                      className={`${primaryButton} !py-1.5 !px-3 !text-sm`}
                    >
                      {uploading ? 'Uploading…' : 'Upload logo'}
                    </button>
                    <span className="ml-3 text-xs text-slate-400">PNG, JPG, SVG, WebP — max 2 MB</span>
                  </div>

                  {/* Or paste URL */}
                  <Field label="Or paste a logo URL">
                    <input
                      type="url"
                      value={form.logoUrl}
                      onChange={field('logoUrl')}
                      placeholder="https://example.com/logo.png"
                      className={`${inputClass} mt-1`}
                    />
                  </Field>

                  {uploadError && (
                    <p className="text-xs text-red-600">{uploadError}</p>
                  )}
                </div>
              </div>
            </div>

            <Field label="Organisation Name" hint="Shown next to the logo in the driver app">
              <input
                type="text"
                value={form.name}
                onChange={field('name')}
                placeholder="e.g. DelMoc Supply Chain"
                maxLength={80}
                className={`${inputClass} mt-1`}
              />
            </Field>

            <Field label="Tagline" hint="Shown below the name in a smaller font">
              <input
                type="text"
                value={form.tagline}
                onChange={field('tagline')}
                placeholder="e.g. Supply Chain Solutions"
                maxLength={100}
                className={`${inputClass} mt-1`}
              />
            </Field>
          </div>
        </Card>

        {/* ── Mileage targets ──────────────────────────────────────────── */}
        <Card
          title="Mileage Targets"
          description="These targets drive the speedometer gauge and performance % shown to drivers"
        >
          <div className="space-y-5 p-5 sm:p-6">
            <div className="grid grid-cols-2 gap-4">
              <Field label="Target Fuel Efficiency" hint="Number displayed as the gauge target">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.targetFuelEfficiency}
                  onChange={field('targetFuelEfficiency')}
                  placeholder="5.80"
                  className={`${inputClass} mt-1`}
                />
              </Field>
              <Field label="Unit / Label" hint="Displayed after the number">
                <input
                  type="text"
                  value={form.targetMileageLabel}
                  onChange={field('targetMileageLabel')}
                  placeholder="KM/L"
                  maxLength={10}
                  className={`${inputClass} mt-1`}
                />
              </Field>
            </div>

            {/* Live preview */}
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
              <p className="text-xs text-slate-400 mb-2">Driver app preview</p>
              <div className="flex items-center gap-6">
                <div className="text-center">
                  <p className="text-xs text-slate-500">Target Mileage</p>
                  <p className="text-2xl font-black text-slate-800">
                    {form.targetFuelEfficiency || '—'}
                  </p>
                  <p className="text-xs text-slate-500">{form.targetMileageLabel || 'KM/L'}</p>
                </div>
                <div className="text-slate-300 text-xl">|</div>
                <div className="text-center">
                  <p className="text-xs text-slate-500">Expected Mileage</p>
                  <p className="text-2xl font-black text-slate-800">
                    {form.targetFuelEfficiency || '—'}
                  </p>
                  <p className="text-xs text-slate-500">{form.targetMileageLabel || 'KM/L'}</p>
                </div>
              </div>
            </div>
          </div>
        </Card>

        {/* ── Save ─────────────────────────────────────────────────────── */}
        {saveError && <ErrorBanner message={saveError} />}

        <div className="flex items-center gap-4">
          <button type="submit" disabled={saving} className={primaryButton}>
            {saving ? 'Saving…' : 'Save settings'}
          </button>
          {saved && (
            <span className="flex items-center gap-1.5 text-sm text-emerald-600 font-medium">
              <SvgIcon paths={['M20 6 9 17l-5-5']} size={16} />
              Saved
            </span>
          )}
        </div>
      </form>
    </main>
  );
}
