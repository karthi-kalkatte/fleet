'use client';

import { Field, inputClass, ghostButton } from '@/components/ui';

export type LrParty = { name: string; address: string; gst: string; contact: string };
export type LrCommodity = { description: string; shipmentValue: string; quantity: string; packageType: string };

export type LrState = {
  docketNumber: string;
  shipmentDate: string;
  vehicleNumber: string;
  modeOfShipment: string;
  fleetType: string;
  origin: string;
  destination: string;
  consignor: LrParty;
  consignee: LrParty;
  modeOfPayment: string;
  invoiceNo: string;
  invoiceDate: string;
  grossWeight: string;
  commodities: LrCommodity[];
};

export type LrDetailsApi = {
  docketNumber?: string;
  shipmentDate?: string;
  vehicleNumber?: string;
  modeOfShipment?: string;
  fleetType?: string;
  origin?: string;
  destination?: string;
  consignor?: Partial<{ name: string; address: string; gst: string; contact: string }>;
  consignee?: Partial<{ name: string; address: string; gst: string; contact: string }>;
  modeOfPayment?: string;
  invoiceNo?: string;
  invoiceDate?: string;
  grossWeight?: string;
  commodities?: Partial<{ description: string; shipmentValue: string; quantity: string; packageType: string }>[];
};

const emptyParty: LrParty = { name: '', address: '', gst: '', contact: '' };
const emptyCommodity: LrCommodity = { description: '', shipmentValue: '', quantity: '', packageType: '' };

export const emptyLr: LrState = {
  docketNumber: '', shipmentDate: '', vehicleNumber: '', modeOfShipment: 'Road', fleetType: '',
  origin: '', destination: '', consignor: { ...emptyParty }, consignee: { ...emptyParty },
  modeOfPayment: 'TBB', invoiceNo: '', invoiceDate: '', grossWeight: '',
  commodities: [{ ...emptyCommodity }],
};

const PAYMENT_MODES = [
  { value: 'TBB', label: 'TBB (To be billed)' },
  { value: 'PAID', label: 'Paid' },
  { value: 'TO_PAY', label: 'To pay' },
  { value: 'COD', label: 'COD / DOD' },
];

function party(p?: Partial<LrParty>): LrParty {
  return { name: p?.name ?? '', address: p?.address ?? '', gst: p?.gst ?? '', contact: p?.contact ?? '' };
}

export function lrFromApi(details: LrDetailsApi | null | undefined): LrState {
  if (!details) return { ...emptyLr, consignor: { ...emptyParty }, consignee: { ...emptyParty }, commodities: [{ ...emptyCommodity }] };
  return {
    docketNumber: details.docketNumber ?? '',
    shipmentDate: details.shipmentDate ?? '',
    vehicleNumber: details.vehicleNumber ?? '',
    modeOfShipment: details.modeOfShipment ?? 'Road',
    fleetType: details.fleetType ?? '',
    origin: details.origin ?? '',
    destination: details.destination ?? '',
    consignor: party(details.consignor),
    consignee: party(details.consignee),
    modeOfPayment: details.modeOfPayment ?? 'TBB',
    invoiceNo: details.invoiceNo ?? '',
    invoiceDate: details.invoiceDate ?? '',
    grossWeight: details.grossWeight ?? '',
    commodities: details.commodities?.length
      ? details.commodities.map((c) => ({
          description: c.description ?? '',
          shipmentValue: c.shipmentValue ?? '',
          quantity: c.quantity ?? '',
          packageType: c.packageType ?? '',
        }))
      : [{ ...emptyCommodity }],
  };
}

function clean(v: string): string | undefined {
  const t = v.trim();
  return t === '' ? undefined : t;
}

function cleanParty(p: LrParty) {
  const out = {
    name: clean(p.name),
    address: clean(p.address),
    gst: clean(p.gst)?.toUpperCase(),
    contact: clean(p.contact),
  };
  if (Object.values(out).every((v) => v === undefined)) return undefined;
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined));
}

export function lrToApi(lr: LrState): LrDetailsApi {
  const commodities = lr.commodities
    .filter((c) => c.description.trim() !== '')
    .map((c) => ({
      description: c.description.trim(),
      shipmentValue: clean(c.shipmentValue),
      quantity: clean(c.quantity),
      packageType: clean(c.packageType),
    }));

  return {
    docketNumber: clean(lr.docketNumber),
    shipmentDate: clean(lr.shipmentDate),
    vehicleNumber: clean(lr.vehicleNumber)?.toUpperCase(),
    modeOfShipment: clean(lr.modeOfShipment),
    fleetType: clean(lr.fleetType),
    origin: clean(lr.origin),
    destination: clean(lr.destination),
    consignor: cleanParty(lr.consignor),
    consignee: cleanParty(lr.consignee),
    modeOfPayment: clean(lr.modeOfPayment),
    invoiceNo: clean(lr.invoiceNo),
    invoiceDate: clean(lr.invoiceDate),
    grossWeight: clean(lr.grossWeight),
    commodities,
  } as LrDetailsApi;
}

function PartyFields({ title, value, onChange }: { title: string; value: LrParty; onChange: (p: LrParty) => void }) {
  const set = (k: keyof LrParty) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    onChange({ ...value, [k]: e.target.value });
  return (
    <div className="space-y-3 rounded-xl border border-slate-200 p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</p>
      <Field label="Name"><input maxLength={200} value={value.name} onChange={set('name')} className={inputClass} /></Field>
      <Field label="Address"><textarea rows={2} maxLength={500} value={value.address} onChange={set('address')} className={inputClass} /></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="GST"><input maxLength={20} value={value.gst} onChange={set('gst')} className={inputClass} /></Field>
        <Field label="Contact"><input maxLength={30} value={value.contact} onChange={set('contact')} className={inputClass} /></Field>
      </div>
    </div>
  );
}

export function LrForm({
  value,
  onChange,
  disabled = false,
}: {
  value: LrState;
  onChange: (lr: LrState) => void;
  disabled?: boolean;
}) {
  const set = (k: keyof LrState) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    onChange({ ...value, [k]: e.target.value });

  function setCommodity(index: number, patch: Partial<LrCommodity>) {
    onChange({
      ...value,
      commodities: value.commodities.map((c, i) => (i === index ? { ...c, ...patch } : c)),
    });
  }

  return (
    <fieldset disabled={disabled} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Docket number"><input maxLength={50} value={value.docketNumber} onChange={set('docketNumber')} className={inputClass} /></Field>
        <Field label="Shipment date"><input type="date" value={value.shipmentDate} onChange={set('shipmentDate')} className={inputClass} /></Field>
        <Field label="Vehicle number"><input maxLength={20} value={value.vehicleNumber} onChange={set('vehicleNumber')} className={inputClass} /></Field>
        <Field label="Mode of shipment"><input maxLength={50} value={value.modeOfShipment} onChange={set('modeOfShipment')} className={inputClass} /></Field>
        <Field label="Fleet type"><input maxLength={100} value={value.fleetType} onChange={set('fleetType')} className={inputClass} placeholder="e.g. 10ft vehicle" /></Field>
        <Field label="Mode of payment">
          <select value={value.modeOfPayment} onChange={set('modeOfPayment')} className={inputClass}>
            {PAYMENT_MODES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
        </Field>
        <Field label="Origin"><input maxLength={200} value={value.origin} onChange={set('origin')} className={inputClass} /></Field>
        <Field label="Destination"><input maxLength={200} value={value.destination} onChange={set('destination')} className={inputClass} /></Field>
        <Field label="Gross weight"><input maxLength={50} value={value.grossWeight} onChange={set('grossWeight')} className={inputClass} /></Field>
        <Field label="Invoice number"><input maxLength={100} value={value.invoiceNo} onChange={set('invoiceNo')} className={inputClass} /></Field>
        <Field label="Invoice date"><input type="date" value={value.invoiceDate} onChange={set('invoiceDate')} className={inputClass} /></Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <PartyFields title="Consignor" value={value.consignor} onChange={(consignor) => onChange({ ...value, consignor })} />
        <PartyFields title="Consignee" value={value.consignee} onChange={(consignee) => onChange({ ...value, consignee })} />
      </div>

      <div className="space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Commodities</p>
        {value.commodities.map((c, i) => (
          <div key={i} className="grid gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-5">
            <div className="sm:col-span-2">
              <Field label="Description"><input maxLength={300} value={c.description} onChange={(e) => setCommodity(i, { description: e.target.value })} className={inputClass} /></Field>
            </div>
            <Field label="Shipment value"><input maxLength={200} value={c.shipmentValue} onChange={(e) => setCommodity(i, { shipmentValue: e.target.value })} className={inputClass} /></Field>
            <Field label="Quantity"><input maxLength={100} value={c.quantity} onChange={(e) => setCommodity(i, { quantity: e.target.value })} className={inputClass} /></Field>
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <Field label="Package type"><input maxLength={100} value={c.packageType} onChange={(e) => setCommodity(i, { packageType: e.target.value })} className={inputClass} /></Field>
              </div>
              {value.commodities.length > 1 && (
                <button
                  type="button"
                  onClick={() => onChange({ ...value, commodities: value.commodities.filter((_, idx) => idx !== i) })}
                  className={ghostButton}
                >
                  Remove
                </button>
              )}
            </div>
          </div>
        ))}
        <button
          type="button"
          onClick={() => onChange({ ...value, commodities: [...value.commodities, { ...emptyCommodity }] })}
          className={ghostButton}
        >
          Add commodity
        </button>
      </div>
    </fieldset>
  );
}
