'use client';

import type { LrDetailsApi } from '@/components/lr-form';

export type LrTrip = {
  tripNumber: string;
  lrNumber?: string | null;
  lrDetails?: LrDetailsApi | null;
  startLocation: string;
  endLocation: string;
  vehicle?: { registrationNumber: string } | null;
};

const COMPANY = {
  name: 'DelMoc India Business Solution Reg as Phoenix Logistics',
  businessAddress: '#3, 3rd Main Road, 1st Block, 4th Stage, Next to Canara Bank, Basaveshwaranagar, Bangalore 560079',
  contact: '7349494031, 9686010570',
  email: 'info@phoenixlog.co.in, info@delmoc.com',
  web: 'www.delmoc.com',
  registeredAddress: '1st Floor, #2, Sri Guru Krupa, 3rd Cross, A G B 2nd Stage, Mahalakshmipuram, Bengaluru 560086',
  gstin: '29AAVFP6463B1ZR',
  bankName: 'Karnataka Bank Ltd',
  bankAccount: '1042000110144300',
  bankBranchIfsc: 'Basaveshwar Nagar & KARB0000104',
};

const TERMS =
  'Goods to be insured by party at owner risk. Not responsible for breakage or damages etc. Subject to Bangalore jurisdiction only. ' +
  'The carrier will not be responsible for any loss or damage to goods arising from act of god, unexpected and unavoidable circumstances, ' +
  'civil commotion, robbery, theft, actions of dacoits and cheats, heat, fire, rain, leakage or any kind of accident whatsoever. ' +
  'The carrier will not be liable if any goods are declared contraband and confiscated by the government.';

const PRINT_CSS = `
@media print {
  body * { visibility: hidden; }
  #lr-print, #lr-print * { visibility: visible; }
  #lr-print { position: absolute; left: 0; top: 0; width: 100%; padding: 0; }
  .lr-no-print { display: none !important; }
  @page { size: A4; margin: 12mm; }
}
`;

function formatDate(value?: string) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(d);
}

const PAYMENT_LABEL: Record<string, string> = {
  TBB: 'TBB', PAID: 'Paid', TO_PAY: 'To Pay', COD: 'COD / DOD',
};

function Cell({ label, value, className = '' }: { label: string; value?: string | null; className?: string }) {
  return (
    <div className={`border border-slate-800 p-1.5 ${className}`}>
      <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="min-h-[1.1rem] text-[12px] text-slate-900">{value || ' '}</p>
    </div>
  );
}

export default function LrDocument({ trip }: { trip: LrTrip }) {
  const d = trip.lrDetails ?? {};
  const commodities = d.commodities?.length ? d.commodities : [{}];
  const docket = d.docketNumber || trip.lrNumber || trip.tripNumber;

  return (
    <div className="bg-white p-6 text-slate-900" id="lr-print">
      <style dangerouslySetInnerHTML={{ __html: PRINT_CSS }} />

      <div className="border-2 border-slate-900">
        <div className="grid grid-cols-[1fr_auto] border-b-2 border-slate-900">
          <div className="p-3 text-center">
            <p className="text-base font-bold">{COMPANY.name}</p>
            <p className="text-[11px]">{COMPANY.businessAddress}</p>
            <p className="text-[11px]">Contact: {COMPANY.contact} · {COMPANY.email} · {COMPANY.web}</p>
            <p className="mt-1 text-[11px] font-semibold">Registered office</p>
            <p className="text-[11px]">{COMPANY.registeredAddress}</p>
            <p className="text-[11px]">GSTIN/UIN: {COMPANY.gstin} · State: Karnataka, code 29</p>
          </div>
          <div className="w-56 border-l-2 border-slate-900 p-3 text-right">
            <p className="text-[11px] font-semibold">Consignee / Consignor / POD copy</p>
            <p className="mt-2 text-[12px]">Shipment date: <span className="font-semibold">{formatDate(d.shipmentDate) || '—'}</span></p>
            <p className="mt-1 text-sm font-bold text-red-600">Docket No: {docket}</p>
          </div>
        </div>

        <div className="grid grid-cols-3">
          <Cell label="Vehicle no" value={d.vehicleNumber || trip.vehicle?.registrationNumber} />
          <Cell label="Mode of shipment" value={d.modeOfShipment || 'Road'} />
          <Cell label="Fleet type" value={d.fleetType} />
        </div>
        <div className="grid grid-cols-2">
          <Cell label="Origin" value={d.origin || trip.startLocation} />
          <Cell label="Destination" value={d.destination || trip.endLocation} />
        </div>
        <div className="grid grid-cols-2">
          <div className="border border-slate-800 p-1.5">
            <p className="text-[9px] font-semibold uppercase text-slate-500">Consignee</p>
            <p className="text-[12px] font-semibold">{d.consignee?.name || ' '}</p>
            <p className="whitespace-pre-line text-[11px]">{d.consignee?.address || ''}</p>
            <p className="text-[11px]">GST: {d.consignee?.gst || 'NA'} · Contact: {d.consignee?.contact || 'NA'}</p>
          </div>
          <div className="border border-slate-800 p-1.5">
            <p className="text-[9px] font-semibold uppercase text-slate-500">Consignor</p>
            <p className="text-[12px] font-semibold">{d.consignor?.name || ' '}</p>
            <p className="whitespace-pre-line text-[11px]">{d.consignor?.address || ''}</p>
            <p className="text-[11px]">GST: {d.consignor?.gst || 'NA'} · Contact: {d.consignor?.contact || 'NA'}</p>
          </div>
        </div>
        <div className="grid grid-cols-4">
          <Cell label="Mode of payment" value={PAYMENT_LABEL[d.modeOfPayment ?? 'TBB'] ?? d.modeOfPayment} />
          <Cell label="Invoice no." value={d.invoiceNo} />
          <Cell label="Invoice date" value={formatDate(d.invoiceDate)} />
          <Cell label="Gross weight" value={d.grossWeight} />
        </div>

        <table className="w-full border-collapse text-[12px]">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-slate-800 p-1.5 text-left">Description</th>
              <th className="border border-slate-800 p-1.5 text-left">Shipment value</th>
              <th className="border border-slate-800 p-1.5 text-left">Quantity</th>
              <th className="border border-slate-800 p-1.5 text-left">Type of package</th>
            </tr>
          </thead>
          <tbody>
            {commodities.map((c, i) => (
              <tr key={i}>
                <td className="border border-slate-800 p-1.5">{c.description || ' '}</td>
                <td className="border border-slate-800 p-1.5">{c.shipmentValue || 'As per invoice'}</td>
                <td className="border border-slate-800 p-1.5">{c.quantity || 'As per invoice'}</td>
                <td className="border border-slate-800 p-1.5">{c.packageType || ' '}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="grid grid-cols-[1fr_1fr] border-t-2 border-slate-900">
          <div className="border-r-2 border-slate-900 p-2">
            <p className="text-[10px] font-semibold">Payment for COD / DOD is accepted only by cheque or DD, or to:</p>
            <p className="text-[11px]">Bank: {COMPANY.bankName} · A/c: {COMPANY.bankAccount}</p>
            <p className="text-[11px]">Branch &amp; IFSC: {COMPANY.bankBranchIfsc}</p>
          </div>
          <div className="p-2">
            <p className="text-[10px] leading-snug text-slate-700">{TERMS}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 border-t-2 border-slate-900 text-[11px]">
          <div className="flex h-24 flex-col justify-end border-r-2 border-slate-900 p-2 text-center">
            <p>Sign &amp; stamp of receiver</p>
          </div>
          <div className="flex h-24 flex-col justify-end p-2 text-center">
            <p>For {COMPANY.name.split(' Reg ')[0]}</p>
          </div>
        </div>
      </div>

      <div className="lr-no-print mt-4 flex justify-end">
        <button
          type="button"
          onClick={() => window.print()}
          className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
        >
          Print / Save as PDF
        </button>
      </div>
    </div>
  );
}
