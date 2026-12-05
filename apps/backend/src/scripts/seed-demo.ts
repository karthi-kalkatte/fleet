/**
 * Demo data seed for the local dev database.
 *
 * Every demo row is identifiable:
 *   - users have phones 9900000001 … 9900000099 (name starts with "DEMO")
 *   - trips / bookings / invoices / bills / vehicles use "DEMO-" number prefixes
 *   - customers, suppliers, locations, bank references use "DEMO" prefixes
 *
 * Usage (from apps/backend):
 *   npm run build
 *   node --env-file=.env dist/scripts/seed-demo.js            # seed (aborts if demo data exists)
 *   node --env-file=.env dist/scripts/seed-demo.js --reset    # delete demo rows, then seed again
 */
import { randomUUID } from 'node:crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import {
  AdvanceRequestStatus,
  AttendanceStatus,
  BidStatus,
  BookingStatus,
  ClaimStatus,
  ClaimType,
  CompensationBasis,
  DailyWageMethod,
  DriverDocumentStatus,
  DriverDocumentType,
  DriverStatus,
  ExpenseCategory,
  ExpenseStatus,
  FuelEntryStatus,
  InvoiceStatus,
  LeaveRequestStatus,
  MaintenanceStatus,
  MaintenanceType,
  NotificationType,
  PaymentMethod,
  PayrollAdjustmentType,
  PayrollPeriodStatus,
  PrismaClient,
  TripStatus,
  TripUpdateType,
  UserRole,
  VehicleDocumentType,
  VehicleStatus,
  VehicleType,
} from '../generated/prisma/client.js';
import type { Prisma } from '../generated/prisma/client.js';

const PHONE_PREFIX = '99000000';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL is not set. Run with: node --env-file=.env dist/scripts/seed-demo.js');
}
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

// ── helpers ────────────────────────────────────────────────────────────────

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const TODAY = (() => {
  const n = new Date();
  return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate()));
})();
/** Date `offset` days from today (UTC) at `hour` UTC. */
const dayAt = (offset: number, hour = 0) => new Date(TODAY.getTime() + offset * DAY_MS + hour * HOUR_MS);
const pad = (n: number, w = 4) => String(n).padStart(w, '0');
const money = (n: number) => (Math.round(n * 100) / 100).toFixed(2);
const rep = <T>(n: number, v: T): T[] => Array.from({ length: n }, () => v);

const CITY: Record<string, [number, number]> = {
  Mumbai: [19.076, 72.8777],
  Pune: [18.5204, 73.8567],
  Bengaluru: [12.9716, 77.5946],
  Chennai: [13.0827, 80.2707],
  Hyderabad: [17.385, 78.4867],
  Delhi: [28.6139, 77.209],
  Ahmedabad: [23.0225, 72.5714],
  Nagpur: [21.1458, 79.0882],
  Surat: [21.1702, 72.8311],
  Kolkata: [22.5726, 88.3639],
};

const ROUTES: [string, string][] = [
  ['Mumbai', 'Pune'],
  ['Mumbai', 'Ahmedabad'],
  ['Pune', 'Bengaluru'],
  ['Bengaluru', 'Chennai'],
  ['Chennai', 'Hyderabad'],
  ['Hyderabad', 'Nagpur'],
  ['Nagpur', 'Kolkata'],
  ['Surat', 'Delhi'],
  ['Ahmedabad', 'Delhi'],
  ['Mumbai', 'Nagpur'],
  ['Delhi', 'Kolkata'],
  ['Pune', 'Hyderabad'],
];

/** Great-circle distance × 1.25 as a rough road distance. */
function roadKm(from: string, to: string): number {
  const [lat1, lon1] = CITY[from];
  const [lat2, lon2] = CITY[to];
  const rad = (x: number) => (x * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * 6371 * Math.asin(Math.sqrt(a)) * 1.25);
}

const VEHICLE_TYPES: VehicleType[] = [
  VehicleType.OPEN,
  VehicleType.CLOSED,
  VehicleType.CONTAINER,
  VehicleType.TRAILER,
  VehicleType.REFRIGERATED,
  VehicleType.TANKER,
  VehicleType.FLATBED,
  VehicleType.OPEN,
];

const MATERIALS = [
  'Cotton fabric bales',
  'Steel coils',
  'Frozen peas (cold chain)',
  'Electronic appliances',
  'Cement bags',
  'Auto parts',
  'Rice bags',
  'Paper reels',
];

const LR_PAYMENT_MODES = ['TBB', 'PAID', 'TO_PAY', 'COD'] as const;
const PAYMENT_METHODS: PaymentMethod[] = [PaymentMethod.BANK_TRANSFER, PaymentMethod.UPI, PaymentMethod.CASH, PaymentMethod.BANK_TRANSFER];

// Fixed scenario tables ---------------------------------------------------

/** Trip status per index (24 trips): 5 scheduled, 3 in transit, 4 completed, 9 settled, 3 cancelled. */
const TRIP_STATUSES: TripStatus[] = [
  ...rep(5, TripStatus.CREATED),
  ...rep(3, TripStatus.IN_PROGRESS),
  ...rep(4, TripStatus.COMPLETED),
  ...rep(9, TripStatus.APPROVED),
  ...rep(3, TripStatus.CANCELLED),
];

const BOOKING_FOR: Record<TripStatus, BookingStatus> = {
  CREATED: BookingStatus.SCHEDULED,
  IN_PROGRESS: BookingStatus.IN_TRANSIT,
  COMPLETED: BookingStatus.DELIVERED,
  APPROVED: BookingStatus.INVOICED,
  CANCELLED: BookingStatus.CANCELLED,
};

/** Vendor-trip claims, keyed by trip index. */
const CLAIMS: Record<number, { type: ClaimType; amount: number; status: ClaimStatus; note?: string }> = {
  6: { type: ClaimType.LOADING_HALTING, amount: 900, status: ClaimStatus.PENDING },
  9: { type: ClaimType.UNLOADING_HALTING, amount: 1200, status: ClaimStatus.PENDING },
  12: { type: ClaimType.LOADING_HALTING, amount: 1500, status: ClaimStatus.APPROVED, note: 'DEMO verified against gate pass' },
  15: { type: ClaimType.LOADING_CHARGES, amount: 600, status: ClaimStatus.REJECTED, note: 'DEMO already included in freight' },
};

/** Vendor payments by trip index. */
const VENDOR_PAY: Record<number, 'FULL' | 'HALF' | 'PART'> = { 9: 'PART', 12: 'FULL', 15: 'HALF' };

const DRIVER_NAMES = [
  'DEMO Ramesh Kumar',
  'DEMO Arjun Singh',
  'DEMO Imran Khan',
  'DEMO Govind Patil',
  'DEMO Sunil Yadav',
  'DEMO Prakash Reddy',
];

/** Extra drivers added in the second batch (phones 9900000051–56). */
const EXTRA_DRIVER_NAMES = [
  'DEMO Ravi Shankar',
  'DEMO Dinesh Verma',
  'DEMO Shankar Pillai',
  'DEMO Mohammed Rafi',
  'DEMO Santosh Joshi',
  'DEMO Vinod Tiwari',
];

const VEHICLES: {
  reg: string;
  make: string;
  model: string;
  year: number;
  capacityKg: number;
  odometer: number;
  status: VehicleStatus;
  driver: number | null;
  location: number | null;
}[] = [
  { reg: 'DEMO-MH-12-0001', make: 'Tata', model: 'Prima 4028.S', year: 2021, capacityKg: 28000, odometer: 184250, status: VehicleStatus.ACTIVE, driver: 0, location: 0 },
  { reg: 'DEMO-KA-01-0002', make: 'Ashok Leyland', model: 'U-Truck 3518', year: 2020, capacityKg: 18000, odometer: 262410, status: VehicleStatus.ACTIVE, driver: 1, location: 2 },
  { reg: 'DEMO-MH-14-0003', make: 'Eicher', model: 'Pro 6049', year: 2022, capacityKg: 16000, odometer: 98120, status: VehicleStatus.ACTIVE, driver: 2, location: 0 },
  { reg: 'DEMO-TN-09-0004', make: 'BharatBenz', model: '2823R', year: 2019, capacityKg: 22000, odometer: 412880, status: VehicleStatus.ACTIVE, driver: 3, location: 2 },
  { reg: 'DEMO-DL-01-0005', make: 'Tata', model: 'Ultra 1618', year: 2023, capacityKg: 12000, odometer: 47320, status: VehicleStatus.ACTIVE, driver: 4, location: 3 },
  { reg: 'DEMO-GJ-05-0006', make: 'Mahindra', model: 'Blazo X 35', year: 2021, capacityKg: 35000, odometer: 223560, status: VehicleStatus.ACTIVE, driver: 5, location: 1 },
  { reg: 'DEMO-MH-04-0007', make: 'Tata', model: 'LPT 1613', year: 2018, capacityKg: 14000, odometer: 521900, status: VehicleStatus.MAINTENANCE, driver: null, location: 0 },
  { reg: 'DEMO-UP-14-0008', make: 'Eicher', model: 'Pro 3015', year: 2017, capacityKg: 7500, odometer: 301770, status: VehicleStatus.INACTIVE, driver: null, location: null },
];

/** Extra vehicles (index 0–6 map to extra drivers 0–6; some are standalone/available). */
const EXTRA_VEHICLES: {
  reg: string; make: string; model: string; year: number;
  capacityKg: number; odometer: number; status: VehicleStatus;
  driver: number | null; location: number | null;
}[] = [
  // assigned to extra drivers
  { reg: 'DEMO-RJ-14-0009',  make: 'Tata',          model: 'Prima 2825.K',  year: 2022, capacityKg: 25000, odometer: 72400,  status: VehicleStatus.ACTIVE,       driver: 0, location: 0 },
  { reg: 'DEMO-MH-43-0010',  make: 'Ashok Leyland', model: 'Captain 3518',  year: 2021, capacityKg: 18000, odometer: 148600, status: VehicleStatus.ACTIVE,       driver: 1, location: 1 },
  { reg: 'DEMO-TS-09-0011',  make: 'BharatBenz',    model: '3523R',         year: 2023, capacityKg: 35000, odometer: 42100,  status: VehicleStatus.ACTIVE,       driver: 2, location: 2 },
  { reg: 'DEMO-KA-04-0012',  make: 'Mahindra',      model: 'Furio 17',      year: 2022, capacityKg: 17000, odometer: 91300,  status: VehicleStatus.ACTIVE,       driver: 3, location: 2 },
  { reg: 'DEMO-GJ-01-0013',  make: 'Eicher',        model: 'Pro 8035XP',    year: 2024, capacityKg: 35000, odometer: 18700,  status: VehicleStatus.ACTIVE,       driver: 4, location: 1 },
  { reg: 'DEMO-DL-07-0014',  make: 'Tata',          model: 'Signa 4825.TK', year: 2020, capacityKg: 48000, odometer: 189200, status: VehicleStatus.ACTIVE,       driver: 5, location: 3 },
  // Available without driver (available = unassigned, parked, ready to dispatch)
  { reg: 'DEMO-MH-01-0015',  make: 'Tata',          model: 'Ultra 1518.T',  year: 2023, capacityKg: 15000, odometer: 34600,  status: VehicleStatus.ACTIVE,       driver: null, location: 0 },
  { reg: 'DEMO-KA-53-0016',  make: 'Ashok Leyland', model: 'Dost Strong',   year: 2022, capacityKg: 1000,  odometer: 61200,  status: VehicleStatus.ACTIVE,       driver: null, location: 2 },
  { reg: 'DEMO-MH-15-0017',  make: 'Volvo',         model: 'FH 500',        year: 2021, capacityKg: 40000, odometer: 215800, status: VehicleStatus.ACTIVE,       driver: null, location: 0 },
  // Maintenance / inactive
  { reg: 'DEMO-TN-05-0018',  make: 'Tata',          model: 'LPK 2518',      year: 2016, capacityKg: 25000, odometer: 698000, status: VehicleStatus.MAINTENANCE,  driver: null, location: 2 },
  { reg: 'DEMO-HR-26-0019',  make: 'Eicher',        model: 'Pro 2095XP',    year: 2015, capacityKg: 9500,  odometer: 541000, status: VehicleStatus.INACTIVE,     driver: null, location: null },
];

const CUSTOMERS = [
  {
    name: 'DEMO Sharma Textiles Pvt Ltd', contactPerson: 'DEMO Mr. Sharma', phone: '9900000101', gstin: '29DEMOA1234F1Z5',
    address: 'DEMO Plot 12, Peenya Industrial Area', city: 'Bengaluru', state: 'Karnataka', pincode: '560058', pan: 'DEMOA1234F', creditDays: 30, openingBalance: 0,
  },
  {
    name: 'DEMO Bharat Steel Traders', contactPerson: 'DEMO Mr. Gupta', phone: '9900000102', gstin: '27DEMOB5678G1Z3',
    address: 'DEMO Shop 4, Crawford Market', city: 'Mumbai', state: 'Maharashtra', pincode: '400003', pan: 'DEMOB5678G', creditDays: 45, openingBalance: 25000,
  },
  {
    name: 'DEMO Fresh Harvest Foods', contactPerson: 'DEMO Ms. Kulkarni', phone: '9900000103', gstin: '27DEMOC9012H1Z1',
    address: 'DEMO Gate 3, Market Yard', city: 'Pune', state: 'Maharashtra', pincode: '411037', pan: 'DEMOC9012H', creditDays: 15, openingBalance: 0,
  },
  {
    name: 'DEMO Global Electronics Ltd', contactPerson: 'DEMO Mr. Iyer', phone: '9900000104', gstin: '33DEMOD3456J1Z9',
    address: 'DEMO SEZ Block 7, Sriperumbudur', city: 'Chennai', state: 'Tamil Nadu', pincode: '602105', pan: 'DEMOD3456J', creditDays: 60, openingBalance: 0,
  },
];

// ── reset ──────────────────────────────────────────────────────────────────

async function resetDemo(): Promise<void> {
  const userIds = (await prisma.user.findMany({ where: { phone: { startsWith: PHONE_PREFIX } }, select: { id: true } })).map((u) => u.id);
  const driverIds = (await prisma.driverProfile.findMany({ where: { userId: { in: userIds } }, select: { id: true } })).map((d) => d.id);
  const tripIds = (await prisma.trip.findMany({ where: { tripNumber: { startsWith: 'DEMO-' } }, select: { id: true } })).map((t) => t.id);
  const vehicleIds = (await prisma.vehicle.findMany({ where: { registrationNumber: { startsWith: 'DEMO-' } }, select: { id: true } })).map((v) => v.id);
  const customerIds = (await prisma.customer.findMany({ where: { name: { startsWith: 'DEMO ' } }, select: { id: true } })).map((c) => c.id);
  const supplierIds = (await prisma.supplier.findMany({ where: { OR: [{ name: { startsWith: 'DEMO ' } }, { vendorCode: { startsWith: 'DEMO-' } }] }, select: { id: true } })).map((s) => s.id);
  const locationIds = (await prisma.location.findMany({ where: { name: { startsWith: 'DEMO ' } }, select: { id: true } })).map((l) => l.id);
  const bookingIds = (await prisma.booking.findMany({ where: { bookingNumber: { startsWith: 'DEMO-' } }, select: { id: true } })).map((b) => b.id);
  const periodIds = (await prisma.payrollPeriod.findMany({ where: { createdById: { in: userIds } }, select: { id: true } })).map((p) => p.id);
  const entryIds = (await prisma.payrollEntry.findMany({ where: { OR: [{ payrollPeriodId: { in: periodIds } }, { driverId: { in: driverIds } }] }, select: { id: true } })).map((e) => e.id);
  const advanceIds = (await prisma.driverAdvance.findMany({ where: { driverId: { in: driverIds } }, select: { id: true } })).map((a) => a.id);

  await prisma.notification.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.tripClaim.deleteMany({ where: { tripId: { in: tripIds } } });
  await prisma.supplierPayment.deleteMany({ where: { OR: [{ tripId: { in: tripIds } }, { supplierId: { in: supplierIds } }] } });
  await prisma.customerPayment.deleteMany({ where: { customerId: { in: customerIds } } });
  await prisma.customerInvoice.deleteMany({ where: { customerId: { in: customerIds } } });
  await prisma.supplierBill.deleteMany({ where: { supplierId: { in: supplierIds } } });
  await prisma.expense.deleteMany({ where: { tripId: { in: tripIds } } });
  await prisma.fuelEntry.deleteMany({ where: { tripId: { in: tripIds } } });
  await prisma.gPSLocation.deleteMany({ where: { tripId: { in: tripIds } } });
  await prisma.tripUpdate.deleteMany({ where: { tripId: { in: tripIds } } });
  await prisma.bid.deleteMany({ where: { OR: [{ bookingId: { in: bookingIds } }, { vehicleId: { in: vehicleIds } }, { partnerId: { in: userIds } }] } });
  await prisma.booking.deleteMany({ where: { id: { in: bookingIds } } });
  await prisma.trip.deleteMany({ where: { id: { in: tripIds } } });
  await prisma.maintenanceRecord.deleteMany({ where: { vehicleId: { in: vehicleIds } } });
  await prisma.vehicleDocument.deleteMany({ where: { vehicleId: { in: vehicleIds } } });
  await prisma.payrollAdjustment.deleteMany({ where: { OR: [{ payrollPeriodId: { in: periodIds } }, { driverId: { in: driverIds } }] } });
  await prisma.driverPayment.deleteMany({ where: { payrollEntryId: { in: entryIds } } });
  await prisma.advanceRepayment.deleteMany({ where: { OR: [{ advanceId: { in: advanceIds } }, { payrollEntryId: { in: entryIds } }] } });
  await prisma.payrollEntry.deleteMany({ where: { id: { in: entryIds } } });
  await prisma.payrollPeriod.deleteMany({ where: { id: { in: periodIds } } });
  await prisma.advanceRequest.deleteMany({ where: { driverId: { in: driverIds } } });
  await prisma.driverAdvance.deleteMany({ where: { driverId: { in: driverIds } } });
  await prisma.driverAttendance.deleteMany({ where: { driverId: { in: driverIds } } });
  await prisma.leaveRequest.deleteMany({ where: { driverId: { in: driverIds } } });
  await prisma.driverDocument.deleteMany({ where: { driverId: { in: driverIds } } });
  await prisma.driverCompensation.deleteMany({ where: { driverId: { in: driverIds } } });
  await prisma.vehicle.deleteMany({ where: { id: { in: vehicleIds } } });
  await prisma.driverProfile.deleteMany({ where: { id: { in: driverIds } } });
  await prisma.customer.deleteMany({ where: { id: { in: customerIds } } });
  await prisma.supplier.deleteMany({ where: { id: { in: supplierIds } } });
  await prisma.location.deleteMany({ where: { id: { in: locationIds } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
}

// ── seed ───────────────────────────────────────────────────────────────────

type TripCtx = {
  id: string;
  i: number;
  tripNumber: string;
  status: TripStatus;
  isVendor: boolean;
  d: number;
  from: string;
  to: string;
  km: number;
  scheduled: Date;
  started: Date | null;
  completed: Date | null;
  startOdo: number;
  revenue: number;
  freight: number;
  loading: number;
  unloading: number;
  approvedClaims: number;
  customerIdx: number;
  lrNumber: string | null;
  vehicleType: VehicleType;
};

async function seed(): Promise<void> {
  const tally: Record<string, number> = {};
  const count = (k: string, n = 1) => (tally[k] = (tally[k] ?? 0) + n);

  // Users ------------------------------------------------------------------
  const admin = await prisma.user.create({ data: { name: 'DEMO Super Admin', phone: '9900000001', role: UserRole.SUPER_ADMIN } });
  const manager = await prisma.user.create({ data: { name: 'DEMO Operations Manager', phone: '9900000002', role: UserRole.MANAGER } });
  const accountant = await prisma.user.create({ data: { name: 'DEMO Accountant', phone: '9900000003', role: UserRole.ACCOUNTANT } });
  const partners = [
    await prisma.user.create({ data: { name: 'DEMO Partner Suresh Naidu', phone: '9900000021', role: UserRole.PARTNER } }),
    await prisma.user.create({ data: { name: 'DEMO Partner Meera Iyer', phone: '9900000022', role: UserRole.PARTNER } }),
  ];
  const vendorUser = await prisma.user.create({ data: { name: 'DEMO Vendor Contact', phone: '9900000031', role: UserRole.VENDOR } });
  count('users', 6);

  // Drivers ----------------------------------------------------------------
  const drivers: { userId: string; profileId: string }[] = [];
  for (let i = 0; i < DRIVER_NAMES.length; i++) {
    const user = await prisma.user.create({
      data: {
        name: DRIVER_NAMES[i],
        phone: `990000001${i + 1}`,
        role: UserRole.DRIVER,
        driverProfile: {
          create: {
            employeeCode: `DEMO-EMP-00${i + 1}`,
            licenseNumber: `DEMO-DL-0000${i + 1}`,
            licenseExpiry: i === 2 ? dayAt(20) : dayAt(700 + i * 60),
            emergencyContact: `990000009${i + 1}`,
            address: `DEMO Lane ${i + 1}, Industrial Area`,
            status: DriverStatus.ACTIVE,
          },
        },
      },
      include: { driverProfile: true },
    });
    drivers.push({ userId: user.id, profileId: user.driverProfile!.id });
  }
  count('users', drivers.length);
  count('driverProfiles', drivers.length);

  // Locations, vehicles, documents, maintenance ----------------------------
  const locations = [];
  for (const name of ['DEMO Mumbai Depot', 'DEMO Pune Hub', 'DEMO Bengaluru Yard', 'DEMO Delhi NCR Hub']) {
    locations.push(await prisma.location.create({ data: { name } }));
  }
  count('locations', locations.length);

  const vehicles = [];
  for (const v of VEHICLES) {
    vehicles.push(
      await prisma.vehicle.create({
        data: {
          registrationNumber: v.reg,
          make: v.make,
          model: v.model,
          year: v.year,
          capacityKg: money(v.capacityKg),
          currentOdometer: money(v.odometer),
          status: v.status,
          assignedDriverId: v.driver === null ? null : drivers[v.driver].profileId,
          locationId: v.location === null ? null : locations[v.location].id,
        },
      }),
    );
  }
  count('vehicles', vehicles.length);

  const docTypes: [VehicleDocumentType, number][] = [
    [VehicleDocumentType.RC, 3000],
    [VehicleDocumentType.INSURANCE, 200],
    [VehicleDocumentType.PERMIT, 120],
    [VehicleDocumentType.FITNESS, 300],
    [VehicleDocumentType.PUC, 40],
    [VehicleDocumentType.ROAD_TAX, 90],
  ];
  const vehicleDocs: Prisma.VehicleDocumentCreateManyInput[] = [];
  for (let vi = 0; vi < 7; vi++) {
    for (const [type, base] of docTypes) {
      let off = base + vi * 7;
      if (vi === 1 && type === VehicleDocumentType.INSURANCE) off = -20; // expired → alert demo
      if (vi === 2 && type === VehicleDocumentType.INSURANCE) off = 12; // expiring soon
      if (vi === 0 && type === VehicleDocumentType.PUC) off = -5; // expired
      vehicleDocs.push({
        vehicleId: vehicles[vi].id,
        type,
        documentNumber: `DEMO-${type}-${pad(vi + 1, 2)}`,
        issueDate: dayAt(off - 365),
        expiryDate: dayAt(off),
        notes: 'DEMO document',
      });
    }
  }
  await prisma.vehicleDocument.createMany({ data: vehicleDocs });
  count('vehicleDocuments', vehicleDocs.length);

  await prisma.maintenanceRecord.createMany({
    data: [
      { vehicleId: vehicles[0].id, createdById: manager.id, type: MaintenanceType.SCHEDULED_SERVICE, title: 'DEMO 1,80,000 km scheduled service', vendor: 'DEMO Tyre & Service Works', status: MaintenanceStatus.COMPLETED, scheduledAt: dayAt(-31), completedAt: dayAt(-30), odometer: '183900.00', cost: '8500.00', nextDueOdometer: '223000.00', nextDueAt: dayAt(60) },
      { vehicleId: vehicles[0].id, createdById: manager.id, type: MaintenanceType.TYRE, title: 'DEMO Replace two rear tyres', vendor: 'DEMO Tyre & Service Works', status: MaintenanceStatus.COMPLETED, scheduledAt: dayAt(-13), completedAt: dayAt(-12), odometer: '184000.00', cost: '24000.00' },
      { vehicleId: vehicles[1].id, createdById: manager.id, type: MaintenanceType.REPAIR, title: 'DEMO Clutch plate replacement', description: 'DEMO worn clutch plate, flywheel resurfaced', vendor: 'DEMO Tyre & Service Works', status: MaintenanceStatus.IN_PROGRESS, scheduledAt: dayAt(-2), cost: '18500.00' },
      { vehicleId: vehicles[2].id, createdById: manager.id, type: MaintenanceType.INSPECTION, title: 'DEMO Pre-monsoon inspection', status: MaintenanceStatus.SCHEDULED, scheduledAt: dayAt(7) },
      { vehicleId: vehicles[3].id, createdById: manager.id, type: MaintenanceType.BATTERY, title: 'DEMO Battery replacement', status: MaintenanceStatus.COMPLETED, scheduledAt: dayAt(-40), completedAt: dayAt(-40), odometer: '412000.00', cost: '6200.00' },
      { vehicleId: vehicles[6].id, createdById: manager.id, type: MaintenanceType.REPAIR, title: 'DEMO Engine overhaul', status: MaintenanceStatus.IN_PROGRESS, scheduledAt: dayAt(-9), cost: '65000.00' },
    ],
  });
  count('maintenanceRecords', 6);

  // Attendance (last 10 days, Sundays skipped; today pending) ----------------
  const attendance: Prisma.DriverAttendanceCreateManyInput[] = [];
  for (let di = 0; di < drivers.length; di++) {
    for (let off = 0; off >= -10; off--) {
      const day = dayAt(off);
      if (day.getUTCDay() === 0) continue;
      const k = (di + Math.abs(off)) % 9;
      let status: AttendanceStatus = AttendanceStatus.FULL_DAY;
      if (off === 0) status = AttendanceStatus.PENDING;
      else if (k === 0) status = AttendanceStatus.ABSENT;
      else if (k === 4) status = AttendanceStatus.HALF_DAY;
      attendance.push({
        driverId: drivers[di].profileId,
        attendanceDate: day,
        status,
        checkInAt: status === AttendanceStatus.FULL_DAY || status === AttendanceStatus.HALF_DAY ? dayAt(off, 8) : null,
        checkOutAt: status === AttendanceStatus.FULL_DAY || status === AttendanceStatus.HALF_DAY ? dayAt(off, 19) : null,
        note: status === AttendanceStatus.ABSENT ? 'DEMO sick leave' : null,
        markedById: manager.id,
      });
    }
  }
  await prisma.driverAttendance.createMany({ data: attendance });
  count('driverAttendance', attendance.length);

  // Compensation -----------------------------------------------------------
  const COMP: { basis: CompensationBasis; method: DailyWageMethod | null; amount: number }[] = [
    { basis: CompensationBasis.MONTHLY, method: null, amount: 28000 },
    { basis: CompensationBasis.DAILY, method: DailyWageMethod.ATTENDANCE, amount: 1200 },
    { basis: CompensationBasis.DAILY, method: DailyWageMethod.PER_COMPLETED_TRIP, amount: 900 },
    { basis: CompensationBasis.MONTHLY, method: null, amount: 24000 },
    { basis: CompensationBasis.DAILY, method: DailyWageMethod.PER_WORKING_DAY, amount: 1100 },
    { basis: CompensationBasis.YEARLY, method: null, amount: 360000 },
  ];
  const comps: { id: string }[] = [];
  for (let di = 0; di < drivers.length; di++) {
    const c = COMP[di];
    comps.push(
      await prisma.driverCompensation.create({
        data: {
          driverId: drivers[di].profileId,
          basis: c.basis,
          dailyWageMethod: c.method,
          amount: money(c.amount),
          effectiveFrom: new Date('2026-01-01T00:00:00Z'),
          createdById: admin.id,
        },
      }),
    );
  }
  count('compensations', comps.length);

  // Advances and advance requests ------------------------------------------
  const advance = await prisma.driverAdvance.create({
    data: {
      driverId: drivers[1].profileId,
      amount: money(5000),
      reference: 'DEMO-ADV-001',
      reason: 'DEMO family medical expense',
      grantedAt: dayAt(-40),
      createdById: manager.id,
    },
  });
  await prisma.advanceRequest.create({
    data: {
      driverId: drivers[1].profileId,
      amount: money(5000),
      reason: 'DEMO family medical expense',
      status: AdvanceRequestStatus.APPROVED,
      reviewNote: 'DEMO approved',
      reviewedById: manager.id,
      reviewedAt: dayAt(-41),
      driverAdvanceId: advance.id,
    },
  });
  await prisma.advanceRequest.create({
    data: { driverId: drivers[4].profileId, amount: money(3000), reason: 'DEMO festival expenses', status: AdvanceRequestStatus.PENDING },
  });
  await prisma.advanceRequest.create({
    data: {
      driverId: drivers[5].profileId,
      amount: money(20000),
      reason: 'DEMO personal vehicle purchase',
      status: AdvanceRequestStatus.REJECTED,
      reviewNote: 'DEMO exceeds advance policy limit',
      reviewedById: manager.id,
      reviewedAt: dayAt(-3),
    },
  });
  count('driverAdvances', 1);
  count('advanceRequests', 3);

  // Leave and driver documents ---------------------------------------------
  await prisma.leaveRequest.create({
    data: { driverId: drivers[2].profileId, startDate: dayAt(3), endDate: dayAt(4), reason: 'DEMO family function', status: LeaveRequestStatus.PENDING },
  });
  await prisma.leaveRequest.create({
    data: {
      driverId: drivers[3].profileId,
      startDate: dayAt(-20),
      endDate: dayAt(-19),
      reason: 'DEMO medical checkup',
      status: LeaveRequestStatus.APPROVED,
      reviewedById: manager.id,
      reviewedAt: dayAt(-21),
    },
  });
  await prisma.driverDocument.create({
    data: {
      driverId: drivers[0].profileId,
      type: DriverDocumentType.DRIVING_LICENSE,
      storageKey: 'demo/driver-docs/driver-1/license.pdf',
      fileName: 'DEMO-license.pdf',
      contentType: 'application/pdf',
      sizeBytes: 204800,
      expiresAt: dayAt(700),
      status: DriverDocumentStatus.APPROVED,
      reviewedById: manager.id,
      reviewedAt: dayAt(-30),
    },
  });
  await prisma.driverDocument.create({
    data: {
      driverId: drivers[4].profileId,
      type: DriverDocumentType.DRIVING_LICENSE,
      storageKey: 'demo/driver-docs/driver-5/license.pdf',
      fileName: 'DEMO-license.pdf',
      contentType: 'application/pdf',
      sizeBytes: 178000,
      expiresAt: dayAt(640),
      status: DriverDocumentStatus.PENDING,
    },
  });
  count('leaveRequests', 2);
  count('driverDocuments', 2);

  // Payroll: October (locked) and November (approved) -----------------------
  const ADJUSTMENTS: Record<number, Record<number, { type: PayrollAdjustmentType; amount: number; description: string }[]>> = {
    10: {
      0: [{ type: PayrollAdjustmentType.ALLOWANCE, amount: 800, description: 'DEMO night halt allowance' }],
      2: [{ type: PayrollAdjustmentType.BONUS, amount: 1500, description: 'DEMO festival bonus' }],
    },
    11: {
      0: [{ type: PayrollAdjustmentType.DEDUCTION, amount: 300, description: 'DEMO late fuel receipt penalty' }],
      1: [{ type: PayrollAdjustmentType.INCENTIVE, amount: 500, description: 'DEMO safe driving incentive' }],
      3: [{ type: PayrollAdjustmentType.ALLOWANCE, amount: 400, description: 'DEMO toll reimbursement' }],
    },
  };
  const REPAYMENT: Record<number, Record<number, number>> = { 10: { 1: 1000 }, 11: { 1: 1000 } };

  for (const [month, status] of [
    [10, PayrollPeriodStatus.LOCKED],
    [11, PayrollPeriodStatus.APPROVED],
  ] as const) {
    const clash = await prisma.payrollPeriod.findUnique({ where: { year_month: { year: 2026, month } } });
    if (clash) {
      console.log(`Skipping payroll 2026-${pad(month, 2)}: a non-demo period already exists`);
      continue;
    }
    const period = await prisma.payrollPeriod.create({
      data: {
        year: 2026,
        month,
        status,
        createdById: admin.id,
        approvedById: manager.id,
        approvedAt: dayAt(-20),
        lockedById: status === PayrollPeriodStatus.LOCKED ? accountant.id : null,
        lockedAt: status === PayrollPeriodStatus.LOCKED ? dayAt(-12) : null,
      },
    });
    count('payrollPeriods');

    for (let di = 0; di < drivers.length; di++) {
      const c = COMP[di];
      const fullDays = 24;
      const halfDays = 1;
      const completedTrips = 12 + di;
      let base: number;
      if (c.basis === CompensationBasis.MONTHLY) base = c.amount;
      else if (c.basis === CompensationBasis.YEARLY) base = c.amount / 12;
      else if (c.method === DailyWageMethod.ATTENDANCE) base = fullDays * c.amount + (halfDays * c.amount) / 2;
      else if (c.method === DailyWageMethod.PER_COMPLETED_TRIP) base = completedTrips * c.amount;
      else base = fullDays * c.amount;

      const adj = ADJUSTMENTS[month]?.[di] ?? [];
      const sum = (t: PayrollAdjustmentType) => adj.filter((a) => a.type === t).reduce((s, a) => s + a.amount, 0);
      const incentive = sum(PayrollAdjustmentType.INCENTIVE);
      const bonus = sum(PayrollAdjustmentType.BONUS);
      const allowance = sum(PayrollAdjustmentType.ALLOWANCE);
      const deduction = sum(PayrollAdjustmentType.DEDUCTION);
      const repay = REPAYMENT[month]?.[di] ?? 0;
      const gross = base + incentive + bonus + allowance;
      const net = gross - deduction - repay;

      const entry = await prisma.payrollEntry.create({
        data: {
          payrollPeriodId: period.id,
          driverId: drivers[di].profileId,
          compensationId: comps[di].id,
          fullDays: fullDays.toFixed(2),
          halfDays,
          completedTrips,
          baseAmount: money(base),
          incentiveAmount: money(incentive),
          bonusAmount: money(bonus),
          allowanceAmount: money(allowance),
          deductionAmount: money(deduction),
          advanceRepaymentAmount: money(repay),
          grossAmount: money(gross),
          netAmount: money(net),
        },
      });
      count('payrollEntries');

      for (const a of adj) {
        await prisma.payrollAdjustment.create({
          data: {
            payrollPeriodId: period.id,
            driverId: drivers[di].profileId,
            payrollEntryId: entry.id,
            type: a.type,
            amount: money(a.amount),
            description: a.description,
            createdById: manager.id,
          },
        });
        count('payrollAdjustments');
      }

      if (repay > 0) {
        await prisma.advanceRepayment.create({
          data: {
            advanceId: advance.id,
            payrollEntryId: entry.id,
            amount: money(repay),
            reference: `DEMO-REP-${pad(month, 2)}`,
            recordedById: accountant.id,
          },
        });
        count('advanceRepayments');
      }

      const shouldPay = status === PayrollPeriodStatus.LOCKED || di === 0 || di === 1;
      if (shouldPay) {
        const amount = status === PayrollPeriodStatus.LOCKED || di === 0 ? net : net / 2;
        await prisma.driverPayment.create({
          data: {
            payrollEntryId: entry.id,
            amount: money(amount),
            method: PaymentMethod.BANK_TRANSFER,
            reference: `DEMO-PAY-${pad(month, 2)}-${di + 1}`,
            idempotencyKey: `DEMO-IDEM-${pad(month, 2)}-${di + 1}`,
            paidAt: dayAt(-11),
            recordedById: accountant.id,
          },
        });
        count('driverPayments');
      }
    }
  }

  // Customers and suppliers ------------------------------------------------
  const customers = [];
  for (const c of CUSTOMERS) {
    customers.push(
      await prisma.customer.create({
        data: { ...c, openingBalance: money(c.openingBalance), notes: 'DEMO customer' },
      }),
    );
  }
  count('customers', customers.length);

  const vendor = await prisma.supplier.create({
    data: {
      name: 'DEMO Sai Roadlines',
      category: 'Transporter',
      contactPerson: 'DEMO Vendor Contact',
      phone: '9900000031',
      gstin: '27DEMOV1234F1Z5',
      address: 'DEMO Yard 9, Chakan MIDC',
      city: 'Pune',
      state: 'Maharashtra',
      pincode: '410501',
      pan: 'DEMOV1234F',
      bankName: 'DEMO Bank',
      bankAccount: '000011112222',
      bankIfsc: 'DEMO0000001',
      vendorCode: 'DEMO-V001',
      creditDays: 30,
      notes: 'DEMO transporter with portal login',
      linkedUserId: vendorUser.id,
    },
  });
  const fuelSupplier = await prisma.supplier.create({
    data: {
      name: 'DEMO Highway Fuel Station',
      category: 'Fuel',
      phone: '9900000041',
      address: 'DEMO NH-60 Km 14',
      city: 'Nashik',
      state: 'Maharashtra',
      pincode: '422001',
      bankName: 'DEMO Bank',
      bankAccount: '000033334444',
      bankIfsc: 'DEMO0000002',
      creditDays: 15,
    },
  });
  const tyreSupplier = await prisma.supplier.create({
    data: {
      name: 'DEMO Tyre & Service Works',
      category: 'Maintenance',
      phone: '9900000042',
      address: 'DEMO Plot 22, Bhosari',
      city: 'Pune',
      state: 'Maharashtra',
      pincode: '411026',
      creditDays: 30,
    },
  });
  count('suppliers', 3);

  // Trips, bookings, invoices, expenses, fuel, GPS, updates, claims -------
  const ctxs: TripCtx[] = [];
  const bookingRows: { id: string; ctx: TripCtx }[] = [];
  const gpsRows: Prisma.GPSLocationCreateManyInput[] = [];
  const updateRows: Prisma.TripUpdateCreateManyInput[] = [];
  const expenseRows: Prisma.ExpenseCreateManyInput[] = [];
  const fuelRows: Prisma.FuelEntryCreateManyInput[] = [];
  const claimRows: Prisma.TripClaimCreateManyInput[] = [];
  let invoiceSeq = 0;
  let approvedSeq = 0;

  for (let i = 0; i < TRIP_STATUSES.length; i++) {
    const status = TRIP_STATUSES[i];
    const d = i % drivers.length;
    const [from, to] = ROUTES[i % ROUTES.length];
    const km = roadKm(from, to);
    const isVendor = i % 3 === 0;
    const scheduled = dayAt(status === TripStatus.CREATED ? i + 1 : -(45 - i), 6);
    const hasStarted = status !== TripStatus.CREATED && status !== TripStatus.CANCELLED;
    const started = hasStarted ? new Date(scheduled.getTime() + 75 * 60_000) : null;
    const done = status === TripStatus.COMPLETED || status === TripStatus.APPROVED;
    const completed = done ? new Date(started!.getTime() + Math.round(km / 45) * HOUR_MS) : null;
    const startOdo = VEHICLES[d].odometer - 2000 + i * 50;
    const freight = isVendor ? Math.round((km * 27) / 10) * 10 : 0;
    const loading = isVendor && i % 2 === 1 ? 500 : 0;
    const unloading = isVendor && i % 3 === 0 ? 400 : 0;
    const estRevenue = isVendor ? freight : km * 30;
    const claim = CLAIMS[i];
    const approvedClaims = claim && claim.status === ClaimStatus.APPROVED ? claim.amount : 0;
    const lrFilled = isVendor && (status !== TripStatus.CREATED || i === 3);
    const lrNumber = lrFilled ? `DEMO-LR-${pad(i + 1)}` : null;
    const lrSubmittedAt = lrFilled ? dayAt(scheduled.getUTCDate() === 0 ? 0 : -1, 6) : null;
    const lrConfirmed = lrFilled && (status === TripStatus.APPROVED || status === TripStatus.COMPLETED);
    const podConfirmed = isVendor && status === TripStatus.APPROVED && i !== 15;
    const customerIdx = i % CUSTOMERS.length;
    const consignee = (customerIdx + 1) % CUSTOMERS.length;
    const vehicleType = VEHICLE_TYPES[i % VEHICLE_TYPES.length];
    const tripNumber = `DEMO-TRP-${pad(i + 1)}`;

    const lrDetails: Prisma.InputJsonObject | undefined = lrNumber
      ? {
          docketNumber: lrNumber,
          shipmentDate: scheduled.toISOString(),
          vehicleNumber: VEHICLES[d].reg,
          modeOfShipment: 'Road',
          fleetType: vehicleType,
          origin: from,
          destination: to,
          consignor: {
            name: CUSTOMERS[customerIdx].name,
            address: CUSTOMERS[customerIdx].address,
            gst: CUSTOMERS[customerIdx].gstin,
            contact: CUSTOMERS[customerIdx].phone,
          },
          consignee: {
            name: CUSTOMERS[consignee].name,
            address: CUSTOMERS[consignee].address,
            gst: CUSTOMERS[consignee].gstin,
            contact: CUSTOMERS[consignee].phone,
          },
          modeOfPayment: LR_PAYMENT_MODES[i % LR_PAYMENT_MODES.length],
          invoiceNo: `DEMO-SHIP-${pad(i + 1)}`,
          invoiceDate: dayAt(-2).toISOString(),
          grossWeight: `${16000 + i * 250} KG`,
          commodities: [
            { description: MATERIALS[i % MATERIALS.length], quantity: '120', packageType: 'Bundles', shipmentValue: '450000' },
          ],
          bankName: 'DEMO Bank',
          bankAccount: '000011112222',
          bankIfsc: 'DEMO0000001',
          termsAndConditions: 'DEMO terms: goods carried at owner risk; subject to DEMO jurisdiction.',
        }
      : undefined;

    const trip = await prisma.trip.create({
      data: {
        tripNumber,
        driverId: drivers[d].profileId,
        vehicleId: vehicles[d].id,
        createdById: manager.id,
        startLocation: from,
        endLocation: to,
        startLatitude: CITY[from][0].toFixed(7),
        startLongitude: CITY[from][1].toFixed(7),
        endLatitude: CITY[to][0].toFixed(7),
        endLongitude: CITY[to][1].toFixed(7),
        startOdometer: money(startOdo),
        endOdometer: done ? money(startOdo + km) : null,
        totalDistanceKm: done || status === TripStatus.IN_PROGRESS ? money(km) : null,
        estimatedRevenue: money(estRevenue),
        actualRevenue: done ? money(estRevenue) : null,
        vendorId: isVendor ? vendor.id : null,
        scheduledDate: scheduled,
        vehicleType,
        freightCharges: isVendor ? money(freight) : null,
        loadingCharges: isVendor ? money(loading) : null,
        unloadingCharges: isVendor ? money(unloading) : null,
        lrNumber,
        lrDetails,
        lrSubmittedAt,
        lrConfirmedAt: lrConfirmed ? dayAt(-2, 9) : null,
        status,
        startedAt: started,
        completedAt: completed,
        notes: 'DEMO trip for testing',
      },
    });
    count('trips');

    const ctx: TripCtx = {
      id: trip.id,
      i,
      tripNumber,
      status,
      isVendor,
      d,
      from,
      to,
      km,
      scheduled,
      started,
      completed,
      startOdo,
      revenue: estRevenue,
      freight,
      loading,
      unloading,
      approvedClaims,
      customerIdx,
      lrNumber,
      vehicleType,
    };
    ctxs.push(ctx);

    // Booking for this trip
    const booking = await prisma.booking.create({
      data: {
        bookingNumber: `DEMO-BKG-${pad(i + 1)}`,
        customerId: customers[customerIdx].id,
        vehicleId: vehicles[d].id,
        driverId: drivers[d].profileId,
        tripId: trip.id,
        createdById: manager.id,
        originLocationId: i % 2 === 0 ? locations[i % locations.length].id : null,
        pickupLocation: from,
        dropLocation: to,
        material: MATERIALS[i % MATERIALS.length],
        weightKg: money(16000 + i * 250),
        freightAmount: money(estRevenue),
        scheduledStart: scheduled,
        scheduledEnd: dayAt(status === TripStatus.CREATED ? i + 2 : -(44 - i), 18),
        status: BOOKING_FOR[status],
        notes: 'DEMO booking',
      },
    });
    bookingRows.push({ id: booking.id, ctx });
    count('bookings');

    // Customer invoice for completed / approved trips
    if (done) {
      const subtotal = estRevenue;
      const taxAmount = Math.round(subtotal * 5) / 100;
      const total = subtotal + taxAmount;
      invoiceSeq++;
      let invStatus: InvoiceStatus = InvoiceStatus.UNPAID;
      let paid = 0;
      let issue = dayAt(-3);
      let due = dayAt(27);
      if (status === TripStatus.APPROVED) {
        approvedSeq++;
        issue = dayAt(-50);
        due = dayAt(-20);
        const k = approvedSeq % 3;
        if (k === 0) {
          invStatus = InvoiceStatus.PAID;
          paid = total;
        } else if (k === 1) {
          invStatus = InvoiceStatus.PARTIALLY_PAID;
          paid = Math.round((total / 2) * 100) / 100;
        }
      }
      const invoice = await prisma.customerInvoice.create({
        data: {
          invoiceNumber: `DEMO-INV-${pad(invoiceSeq)}`,
          customerId: customers[customerIdx].id,
          bookingId: booking.id,
          createdById: accountant.id,
          issueDate: issue,
          dueDate: due,
          subtotal: money(subtotal),
          taxPercent: '5.00',
          taxAmount: money(taxAmount),
          total: money(total),
          paidAmount: money(paid),
          status: invStatus,
        },
      });
      count('customerInvoices');
      if (paid > 0) {
        await prisma.customerPayment.create({
          data: {
            customerId: customers[customerIdx].id,
            invoiceId: invoice.id,
            createdById: accountant.id,
            amount: money(paid),
            method: PAYMENT_METHODS[invoiceSeq % PAYMENT_METHODS.length],
            reference: `DEMO-UTR-${pad(invoiceSeq)}`,
            paidAt: dayAt(-10),
            notes: 'DEMO customer payment',
          },
        });
        count('customerPayments');
      }
    }

    // GPS trail: half the route for trips in transit, full for done trips
    if (started && (done || status === TripStatus.IN_PROGRESS)) {
      const points = status === TripStatus.IN_PROGRESS ? 6 : 12;
      const [lat1, lon1] = CITY[from];
      const [lat2, lon2] = CITY[to];
      for (let k = 0; k < points; k++) {
        const f = k / 11;
        gpsRows.push({
          clientEventId: randomUUID(),
          tripId: trip.id,
          driverId: drivers[d].profileId,
          latitude: (lat1 + (lat2 - lat1) * f).toFixed(7),
          longitude: (lon1 + (lon2 - lon1) * f).toFixed(7),
          accuracyMeters: 8,
          speedKph: 45 + (k % 4) * 5,
          heading: 90,
          recordedAt: new Date(started.getTime() + k * 12 * 60_000),
        });
      }
    }

    // Driver updates
    if (status === TripStatus.IN_PROGRESS) {
      updateRows.push(
        { tripId: trip.id, driverId: drivers[d].profileId, type: TripUpdateType.WAITING_FOR_LOAD, description: 'DEMO waiting at loading point for 2 hours', createdAt: new Date(started!.getTime() + HOUR_MS) },
        { tripId: trip.id, driverId: drivers[d].profileId, type: TripUpdateType.TRIP_DELAYED, description: 'DEMO slow traffic near the ghat section', createdAt: new Date(started!.getTime() + 4 * HOUR_MS) },
      );
    } else if (done && i % 2 === 0) {
      updateRows.push({ tripId: trip.id, driverId: drivers[d].profileId, type: TripUpdateType.ADDITIONAL_DETAILS, description: 'DEMO delivered, signed copy collected', createdAt: completed! });
    }

    // Expenses
    const submitter = drivers[d].userId;
    if (status === TripStatus.IN_PROGRESS && i === 5) {
      expenseRows.push({ tripId: trip.id, submittedById: submitter, category: ExpenseCategory.PARKING, amount: money(350), description: 'DEMO overnight parking', status: ExpenseStatus.PENDING });
    }
    if (status === TripStatus.COMPLETED) {
      expenseRows.push(
        { tripId: trip.id, submittedById: submitter, category: ExpenseCategory.TOLL, amount: money(1450), description: 'DEMO FASTag tolls', status: ExpenseStatus.PENDING },
        { tripId: trip.id, submittedById: submitter, category: ExpenseCategory.FOOD, amount: money(320), description: 'DEMO driver meals', status: ExpenseStatus.PENDING },
      );
    }
    if (status === TripStatus.APPROVED) {
      expenseRows.push({ tripId: trip.id, submittedById: submitter, category: ExpenseCategory.TOLL, amount: money(1450), description: 'DEMO FASTag tolls', status: ExpenseStatus.APPROVED, approvedById: manager.id, approvedAt: dayAt(-5) });
      if (i % 2 === 0) {
        expenseRows.push({ tripId: trip.id, submittedById: submitter, category: ExpenseCategory.FOOD, amount: money(320), description: 'DEMO driver meals', status: ExpenseStatus.APPROVED, approvedById: manager.id, approvedAt: dayAt(-5) });
      }
      if (i === 13) {
        expenseRows.push({ tripId: trip.id, submittedById: submitter, category: ExpenseCategory.FOOD, amount: money(2500), description: 'DEMO hotel stay', status: ExpenseStatus.REJECTED, rejectionReason: 'DEMO receipt missing' });
      }
    }

    // Fuel
    if (status === TripStatus.IN_PROGRESS || done) {
      const volume = status === TripStatus.IN_PROGRESS ? 80 : km / 5.8;
      const unitPrice = 92.5 + (i % 3) * 0.4;
      const approvedFuel = status === TripStatus.APPROVED;
      fuelRows.push({
        tripId: trip.id,
        driverId: drivers[d].profileId,
        vehicleId: vehicles[d].id,
        submittedById: submitter,
        volumeLiters: volume.toFixed(3),
        unitPrice: money(unitPrice),
        totalCost: money(Math.round(volume * unitPrice * 100) / 100),
        fuelStation: 'DEMO Highway Fuel Station',
        odometer: money(status === TripStatus.IN_PROGRESS ? startOdo + km / 2 : startOdo + km / 3),
        isFullTank: true,
        status: approvedFuel ? FuelEntryStatus.APPROVED : FuelEntryStatus.PENDING,
        approvedById: approvedFuel ? manager.id : null,
        approvedAt: approvedFuel ? dayAt(-5) : null,
      });
    }

    // Vendor claims
    if (claim) {
      claimRows.push({
        tripId: trip.id,
        createdById: vendorUser.id,
        type: claim.type,
        amount: money(claim.amount),
        description: 'DEMO halting time at site',
        status: claim.status,
        reviewNote: claim.note ?? null,
        reviewedById: claim.status === ClaimStatus.PENDING ? null : manager.id,
        reviewedAt: claim.status === ClaimStatus.PENDING ? null : dayAt(-4),
      });
    }
  }

  // Trip children
  await prisma.gPSLocation.createMany({ data: gpsRows });
  count('gpsPoints', gpsRows.length);
  await prisma.tripUpdate.createMany({ data: updateRows });
  count('tripUpdates', updateRows.length);
  await prisma.expense.createMany({ data: expenseRows });
  count('expenses', expenseRows.length);
  await prisma.fuelEntry.createMany({ data: fuelRows });
  count('fuelEntries', fuelRows.length);
  await prisma.tripClaim.createMany({ data: claimRows });
  count('tripClaims', claimRows.length);

  // Vendor settlement payments (tripId-linked supplier payments)
  for (const ctx of ctxs.filter((c) => c.isVendor)) {
    const mode = VENDOR_PAY[ctx.i];
    if (!mode) continue;
    const payable = ctx.freight + ctx.loading + ctx.unloading + ctx.approvedClaims;
    const amount = mode === 'FULL' ? payable : mode === 'HALF' ? Math.round((payable / 2) * 100) / 100 : 2000;
    await prisma.supplierPayment.create({
      data: {
        supplierId: vendor.id,
        tripId: ctx.id,
        createdById: accountant.id,
        amount: money(amount),
        method: PaymentMethod.BANK_TRANSFER,
        reference: `DEMO-UTR-VND-${pad(ctx.i + 1)}`,
        paidAt: dayAt(-6),
        notes: 'DEMO trip settlement payment',
      },
    });
    count('supplierPayments');
  }

  // Supplier bills and payments
  const bills: { supplierId: string; no: string; subtotal: number; taxPercent: number; paid: number; due: Date; issue: Date; status: InvoiceStatus }[] = [
    { supplierId: fuelSupplier.id, no: 'DEMO-BILL-0001', subtotal: 150000, taxPercent: 0, paid: 150000, due: dayAt(-10), issue: dayAt(-40), status: InvoiceStatus.PAID },
    { supplierId: fuelSupplier.id, no: 'DEMO-BILL-0002', subtotal: 120000, taxPercent: 0, paid: 60000, due: dayAt(5), issue: dayAt(-25), status: InvoiceStatus.PARTIALLY_PAID },
    { supplierId: fuelSupplier.id, no: 'DEMO-BILL-0003', subtotal: 84000, taxPercent: 0, paid: 0, due: dayAt(-5), issue: dayAt(-30), status: InvoiceStatus.UNPAID },
    { supplierId: tyreSupplier.id, no: 'DEMO-BILL-0004', subtotal: 20000, taxPercent: 18, paid: 23600, due: dayAt(-8), issue: dayAt(-30), status: InvoiceStatus.PAID },
    { supplierId: tyreSupplier.id, no: 'DEMO-BILL-0005', subtotal: 12000, taxPercent: 18, paid: 0, due: dayAt(14), issue: dayAt(-2), status: InvoiceStatus.UNPAID },
  ];
  for (const b of bills) {
    const taxAmount = Math.round((b.subtotal * b.taxPercent) / 100 * 100) / 100;
    const total = b.subtotal + taxAmount;
    const bill = await prisma.supplierBill.create({
      data: {
        billNumber: b.no,
        supplierId: b.supplierId,
        createdById: accountant.id,
        billDate: b.issue,
        dueDate: b.due,
        subtotal: money(b.subtotal),
        taxPercent: b.taxPercent.toFixed(2),
        taxAmount: money(taxAmount),
        total: money(total),
        paidAmount: money(b.paid),
        status: b.status,
        description: 'DEMO supplier bill',
      },
    });
    count('supplierBills');
    if (b.paid > 0) {
      await prisma.supplierPayment.create({
        data: {
          supplierId: b.supplierId,
          billId: bill.id,
          createdById: accountant.id,
          amount: money(b.paid),
          method: PaymentMethod.BANK_TRANSFER,
          reference: `DEMO-UTR-${b.no}`,
          paidAt: dayAt(-15),
          notes: 'DEMO bill payment',
        },
      });
      count('supplierPayments');
    }
  }

  // ── Extra drivers ─────────────────────────────────────────────────────────
  const extraDrivers: { userId: string; profileId: string }[] = [];
  for (let i = 0; i < EXTRA_DRIVER_NAMES.length; i++) {
    const eu = await prisma.user.create({
      data: {
        name: EXTRA_DRIVER_NAMES[i],
        phone: `990000005${i + 1}`,
        role: UserRole.DRIVER,
        driverProfile: {
          create: {
            employeeCode: `DEMO-EMP-05${i + 1}`,
            licenseNumber: `DEMO-DL-005${i + 1}`,
            licenseExpiry: dayAt(500 + i * 40),
            emergencyContact: `990000008${i + 1}`,
            address: `DEMO Colony ${i + 1}, Ring Road`,
            status: DriverStatus.ACTIVE,
          },
        },
      },
      include: { driverProfile: true },
    });
    extraDrivers.push({ userId: eu.id, profileId: eu.driverProfile!.id });
  }
  count('users', extraDrivers.length);
  count('driverProfiles', extraDrivers.length);

  // Compensation for extra drivers
  const EXTRA_COMP: { basis: CompensationBasis; method: DailyWageMethod | null; amount: number }[] = [
    { basis: CompensationBasis.MONTHLY,  method: null,                                 amount: 26000 },
    { basis: CompensationBasis.DAILY,    method: DailyWageMethod.ATTENDANCE,           amount: 1100 },
    { basis: CompensationBasis.MONTHLY,  method: null,                                 amount: 30000 },
    { basis: CompensationBasis.DAILY,    method: DailyWageMethod.PER_COMPLETED_TRIP,   amount: 850 },
    { basis: CompensationBasis.YEARLY,   method: null,                                 amount: 390000 },
    { basis: CompensationBasis.DAILY,    method: DailyWageMethod.PER_WORKING_DAY,      amount: 1050 },
  ];
  for (let i = 0; i < extraDrivers.length; i++) {
    const c = EXTRA_COMP[i];
    await prisma.driverCompensation.create({
      data: {
        driverId: extraDrivers[i].profileId,
        basis: c.basis,
        dailyWageMethod: c.method,
        amount: money(c.amount),
        effectiveFrom: new Date('2026-04-01T00:00:00Z'),
        createdById: admin.id,
      },
    });
    count('compensations');
  }

  // Attendance for extra drivers (last 7 days)
  const extraAtt: Prisma.DriverAttendanceCreateManyInput[] = [];
  for (let di = 0; di < extraDrivers.length; di++) {
    for (let off = 0; off >= -7; off--) {
      const day = dayAt(off);
      if (day.getUTCDay() === 0) continue;
      const k = (di * 3 + Math.abs(off)) % 7;
      let aStatus: AttendanceStatus = off === 0 ? AttendanceStatus.PENDING : k === 0 ? AttendanceStatus.ABSENT : AttendanceStatus.FULL_DAY;
      extraAtt.push({
        driverId: extraDrivers[di].profileId,
        attendanceDate: day,
        status: aStatus,
        checkInAt: aStatus === AttendanceStatus.FULL_DAY ? dayAt(off, 8) : null,
        checkOutAt: aStatus === AttendanceStatus.FULL_DAY ? dayAt(off, 18) : null,
        markedById: manager.id,
      });
    }
  }
  await prisma.driverAttendance.createMany({ data: extraAtt });
  count('driverAttendance', extraAtt.length);

  // ── Extra vehicles ────────────────────────────────────────────────────────
  const extraVehicles: { id: string }[] = [];
  for (let vi = 0; vi < EXTRA_VEHICLES.length; vi++) {
    const ev = EXTRA_VEHICLES[vi];
    const driverIdx = ev.driver;
    extraVehicles.push(
      await prisma.vehicle.create({
        data: {
          registrationNumber: ev.reg,
          make: ev.make,
          model: ev.model,
          year: ev.year,
          capacityKg: money(ev.capacityKg),
          currentOdometer: money(ev.odometer),
          status: ev.status,
          assignedDriverId: driverIdx !== null ? extraDrivers[driverIdx].profileId : null,
          locationId: ev.location !== null ? locations[ev.location].id : null,
        },
      }),
    );
  }
  count('vehicles', extraVehicles.length);

  // Vehicle docs for extra vehicles (index 0–8, standard set, all valid)
  const extraDocs: Prisma.VehicleDocumentCreateManyInput[] = [];
  const stdDocTypes: [VehicleDocumentType, number][] = [
    [VehicleDocumentType.RC, 2800],
    [VehicleDocumentType.INSURANCE, 180],
    [VehicleDocumentType.PERMIT, 110],
    [VehicleDocumentType.FITNESS, 280],
    [VehicleDocumentType.PUC, 50],
  ];
  for (let vi = 0; vi < 9; vi++) {
    for (const [type, base] of stdDocTypes) {
      extraDocs.push({
        vehicleId: extraVehicles[vi].id,
        type,
        documentNumber: `DEMO-EX-${type}-${pad(vi + 1, 2)}`,
        issueDate: dayAt(base - 365),
        expiryDate: dayAt(base + vi * 5),
        notes: 'DEMO document',
      });
    }
  }
  await prisma.vehicleDocument.createMany({ data: extraDocs });
  count('vehicleDocuments', extraDocs.length);

  // Maintenance for extra vehicles
  await prisma.maintenanceRecord.createMany({
    data: [
      { vehicleId: extraVehicles[0].id, createdById: manager.id, type: MaintenanceType.SCHEDULED_SERVICE, title: 'DEMO 70,000 km service', status: MaintenanceStatus.COMPLETED, scheduledAt: dayAt(-20), completedAt: dayAt(-19), odometer: '71800.00', cost: '7200.00', nextDueAt: dayAt(100) },
      { vehicleId: extraVehicles[2].id, createdById: manager.id, type: MaintenanceType.TYRE,              title: 'DEMO All-tyre replacement',  status: MaintenanceStatus.SCHEDULED,  scheduledAt: dayAt(14) },
      { vehicleId: extraVehicles[9].id, createdById: manager.id, type: MaintenanceType.REPAIR,            title: 'DEMO Gearbox overhaul',      status: MaintenanceStatus.IN_PROGRESS, scheduledAt: dayAt(-5), cost: '45000.00' },
    ],
  });
  count('maintenanceRecords', 3);

  // ── Extra in-transit trips for extra drivers ──────────────────────────────
  const EXTRA_ROUTES: [string, string][] = [
    ['Mumbai', 'Delhi'],
    ['Pune', 'Kolkata'],
    ['Bengaluru', 'Ahmedabad'],
    ['Chennai', 'Delhi'],
    ['Hyderabad', 'Surat'],
    ['Kolkata', 'Mumbai'],
  ];
  const extraTripIds: string[] = [];
  for (let i = 0; i < extraDrivers.length; i++) {
    const [efrom, eto] = EXTRA_ROUTES[i];
    const ekm = roadKm(efrom, eto);
    const escheduled = dayAt(-3 + i, 5);
    const estarted = new Date(escheduled.getTime() + 90 * 60_000);
    const eOdo = EXTRA_VEHICLES[i].odometer - 500;
    const eTripNo = `DEMO-TRP-${pad(100 + i + 1)}`;
    const eVehicleType = VEHICLE_TYPES[(i + 2) % VEHICLE_TYPES.length];
    const eFreight = Math.round((ekm * 25) / 10) * 10;
    const trip = await prisma.trip.create({
      data: {
        tripNumber: eTripNo,
        driverId: extraDrivers[i].profileId,
        vehicleId: extraVehicles[i].id,
        createdById: manager.id,
        startLocation: efrom,
        endLocation: eto,
        startLatitude: CITY[efrom][0].toFixed(7),
        startLongitude: CITY[efrom][1].toFixed(7),
        endLatitude: CITY[eto][0].toFixed(7),
        endLongitude: CITY[eto][1].toFixed(7),
        startOdometer: money(eOdo),
        estimatedRevenue: money(eFreight),
        scheduledDate: escheduled,
        vehicleType: eVehicleType,
        status: TripStatus.IN_PROGRESS,
        startedAt: estarted,
        notes: 'DEMO in-transit extra trip',
      },
    });
    extraTripIds.push(trip.id);
    count('trips');

    // GPS trail (partial)
    const egpsRows: Prisma.GPSLocationCreateManyInput[] = [];
    const [elat1, elon1] = CITY[efrom];
    const [elat2, elon2] = CITY[eto];
    for (let k = 0; k < 8; k++) {
      const f = (k / 15) * 0.5;
      egpsRows.push({
        clientEventId: randomUUID(),
        tripId: trip.id,
        driverId: extraDrivers[i].profileId,
        latitude: (elat1 + (elat2 - elat1) * f).toFixed(7),
        longitude: (elon1 + (elon2 - elon1) * f).toFixed(7),
        accuracyMeters: 10,
        speedKph: 55 + (k % 3) * 5,
        heading: 45,
        recordedAt: new Date(estarted.getTime() + k * 20 * 60_000),
      });
    }
    await prisma.gPSLocation.createMany({ data: egpsRows });
    count('gpsPoints', 8);

    // One in-transit update per driver
    await prisma.tripUpdate.create({
      data: {
        tripId: trip.id,
        driverId: extraDrivers[i].profileId,
        type: i % 2 === 0 ? TripUpdateType.WAITING_FOR_FUEL : TripUpdateType.TRIP_DELAYED,
        description: i % 2 === 0 ? 'DEMO stopped for fuel – highway pump' : 'DEMO state-border check: ~1 hr delay',
        createdAt: new Date(estarted.getTime() + 3 * HOUR_MS),
      },
    });
    count('tripUpdates');

    // Booking linked to this trip
    await prisma.booking.create({
      data: {
        bookingNumber: `DEMO-BKG-${pad(100 + i + 1)}`,
        customerId: customers[i % customers.length].id,
        vehicleId: extraVehicles[i].id,
        driverId: extraDrivers[i].profileId,
        tripId: trip.id,
        createdById: manager.id,
        pickupLocation: efrom,
        dropLocation: eto,
        material: MATERIALS[(i + 3) % MATERIALS.length],
        weightKg: money(14000 + i * 300),
        freightAmount: money(eFreight),
        scheduledStart: escheduled,
        scheduledEnd: new Date(escheduled.getTime() + (ekm / 45) * HOUR_MS + 4 * HOUR_MS),
        status: BookingStatus.IN_TRANSIT,
        notes: 'DEMO live booking',
      },
    });
    count('bookings');
  }

  // Assign available vehicles notifications
  for (let vi = 6; vi <= 8; vi++) {
    await prisma.notification.create({
      data: { userId: manager.id, title: 'DEMO vehicle available', body: `${EXTRA_VEHICLES[vi].reg} is parked and ready to dispatch`, type: NotificationType.SYSTEM },
    });
    count('notifications');
  }

  // ── Open bookings with many bids ─────────────────────────────────────────
  const OPEN_BKG: { no: string; from: string; to: string; freight: number; material: string; weight: number; customer: number; vehicleType?: string }[] = [
    { no: 'DEMO-BKG-0901', from: 'Mumbai',    to: 'Surat',       freight: 42000, material: 'Cotton fabric bales',  weight: 20000, customer: 0 },
    { no: 'DEMO-BKG-0902', from: 'Pune',      to: 'Ahmedabad',   freight: 36000, material: 'Steel coils',          weight: 22000, customer: 1 },
    { no: 'DEMO-BKG-0903', from: 'Bengaluru', to: 'Hyderabad',   freight: 28000, material: 'Electronic appliances',weight: 10000, customer: 2 },
    { no: 'DEMO-BKG-0904', from: 'Delhi',     to: 'Kolkata',     freight: 55000, material: 'Paper reels',          weight: 24000, customer: 3 },
    { no: 'DEMO-BKG-0905', from: 'Mumbai',    to: 'Nagpur',      freight: 32000, material: 'Auto parts',           weight: 18000, customer: 0 },
    { no: 'DEMO-BKG-0906', from: 'Chennai',   to: 'Bengaluru',   freight: 18000, material: 'Rice bags',            weight: 16000, customer: 1 },
    { no: 'DEMO-BKG-0907', from: 'Hyderabad', to: 'Mumbai',      freight: 47000, material: 'Frozen peas (cold chain)', weight: 8000, customer: 2 },
  ];

  const openIds: string[] = [];
  for (let k = 0; k < OPEN_BKG.length; k++) {
    const b = OPEN_BKG[k];
    const row = await prisma.booking.create({
      data: {
        bookingNumber: b.no,
        customerId: customers[b.customer].id,
        createdById: manager.id,
        pickupLocation: b.from,
        dropLocation: b.to,
        material: b.material,
        weightKg: money(b.weight),
        freightAmount: money(b.freight),
        scheduledStart: dayAt(5 + k, 7),
        scheduledEnd: dayAt(6 + k, 20),
        status: BookingStatus.REQUESTED,
        notes: 'DEMO open booking awaiting assignment / bids',
      },
    });
    openIds.push(row.id);
  }
  count('bookings', OPEN_BKG.length);

  // Also one SCHEDULED booking with vehicle already assigned (from extra fleet)
  const scheduledOpenBkg = await prisma.booking.create({
    data: {
      bookingNumber: 'DEMO-BKG-0910',
      customerId: customers[0].id,
      vehicleId: extraVehicles[6].id,  // available vehicle
      driverId: null,
      createdById: manager.id,
      pickupLocation: 'Mumbai',
      dropLocation: 'Pune',
      material: 'Cement bags',
      weightKg: '15000.00',
      freightAmount: money(12000),
      scheduledStart: dayAt(2, 6),
      scheduledEnd: dayAt(2, 14),
      status: BookingStatus.SCHEDULED,
      notes: 'DEMO scheduled – vehicle assigned, driver pending',
    },
  });
  count('bookings');

  // Bids: many bids across open bookings (bookingId XOR vehicleId)
  const bidData: Prisma.BidCreateManyInput[] = [
    // BKG-0901 – 3 bids
    { partnerId: partners[0].id, bookingId: openIds[0], amount: money(42000), note: 'DEMO can dispatch tomorrow',               status: BidStatus.PENDING },
    { partnerId: partners[1].id, bookingId: openIds[0], amount: money(40500), note: 'DEMO GPS-tracked, 2-day delivery',        status: BidStatus.PENDING },
    // BKG-0902 – 3 bids (one rejected)
    { partnerId: partners[0].id, bookingId: openIds[1], amount: money(36000), note: 'DEMO early rate',                         status: BidStatus.REJECTED, rejectionNote: 'DEMO rate below market', reviewedById: manager.id, reviewedAt: dayAt(-2) },
    { partnerId: partners[1].id, bookingId: openIds[1], amount: money(37500), note: 'DEMO includes toll reimbursement',        status: BidStatus.PENDING },
    // BKG-0903 – 2 bids, one accepted
    { partnerId: partners[0].id, bookingId: openIds[2], amount: money(28000), note: 'DEMO own truck, driver experienced',      status: BidStatus.PENDING },
    { partnerId: partners[1].id, bookingId: openIds[2], amount: money(27500), note: 'DEMO competitive rate',                   status: BidStatus.ACCEPTED, reviewedById: manager.id, reviewedAt: dayAt(-1) },
    // BKG-0904 – 2 bids (high-value Delhi–Kolkata)
    { partnerId: partners[0].id, bookingId: openIds[3], amount: money(55000), note: 'DEMO 40T truck, door-to-door',            status: BidStatus.PENDING },
    { partnerId: partners[1].id, bookingId: openIds[3], amount: money(53000), note: 'DEMO with GPS + ePOD',                   status: BidStatus.PENDING },
    // BKG-0905 – 1 bid
    { partnerId: partners[0].id, bookingId: openIds[4], amount: money(32500), note: 'DEMO open truck, available immediately',  status: BidStatus.PENDING },
    // BKG-0906 – 2 bids
    { partnerId: partners[1].id, bookingId: openIds[5], amount: money(18000), note: 'DEMO 1-day run, overnight possible',      status: BidStatus.PENDING },
    { partnerId: partners[0].id, bookingId: openIds[5], amount: money(17500), note: 'DEMO local carrier',                     status: BidStatus.REJECTED, rejectionNote: 'DEMO vehicle not compliant', reviewedById: manager.id, reviewedAt: dayAt(-1) },
    // BKG-0907 – refrigerated, 2 bids
    { partnerId: partners[1].id, bookingId: openIds[6], amount: money(47000), note: 'DEMO reefer truck, pre-cooled',           status: BidStatus.PENDING },
    { partnerId: partners[0].id, bookingId: openIds[6], amount: money(49000), note: 'DEMO certified cold-chain carrier',       status: BidStatus.PENDING },
  ];
  await prisma.bid.createMany({ data: bidData });
  count('bids', bidData.length);

  // Notifications ----------------------------------------------------------
  const notes: Prisma.NotificationCreateManyInput[] = [
    { userId: admin.id,       title: 'DEMO seed data loaded',         body: 'Full demo dataset ready. All rows prefixed DEMO.',              type: NotificationType.SYSTEM },
    { userId: manager.id,     title: 'DEMO expense awaiting approval', body: 'DEMO-TRP-006 parking expense submitted',                       type: NotificationType.EXPENSE_SUBMITTED },
    { userId: manager.id,     title: 'DEMO leave requested',           body: `${DRIVER_NAMES[2]} requested leave on DEMO-2026-12-08`,       type: NotificationType.LEAVE_REQUESTED },
    { userId: manager.id,     title: 'DEMO advance requested',         body: `${DRIVER_NAMES[4]} requested ₹3,000`,                         type: NotificationType.ADVANCE_REQUESTED },
    { userId: manager.id,     title: 'DEMO 7 open bookings',           body: '7 bookings awaiting vehicle/driver assignment',                type: NotificationType.SYSTEM },
    { userId: accountant.id,  title: 'DEMO payroll approved',          body: 'November 2026 payroll approved, ready for payment',            type: NotificationType.SYSTEM },
    { userId: accountant.id,  title: 'DEMO supplier bill overdue',     body: 'DEMO-BILL-0003 from DEMO Highway Fuel Station is overdue',     type: NotificationType.SYSTEM },
    { userId: vendorUser.id,  title: 'DEMO LR and POD pending',        body: 'Fill the LR for DEMO-TRP-001 and upload POD where delivered', type: NotificationType.SYSTEM },
    { userId: partners[0].id, title: 'DEMO bid submitted',             body: 'Your bid on DEMO-BKG-0901 is pending review',                 type: NotificationType.SYSTEM },
    { userId: partners[1].id, title: 'DEMO bid accepted',              body: 'Your bid on DEMO-BKG-0903 was accepted',                      type: NotificationType.SYSTEM },
  ];
  // Original drivers
  drivers.forEach((drv, di) => {
    notes.push({ userId: drv.userId, title: 'DEMO trip assigned', body: `Trip ${ctxs[di].tripNumber}: ${ctxs[di].from} → ${ctxs[di].to}`, type: NotificationType.TRIP_ASSIGNED });
    if (di === 0) notes.push({ userId: drv.userId, title: 'DEMO salary credited', body: 'October 2026 salary credited', type: NotificationType.SALARY_CREDITED, readAt: dayAt(-10) });
  });
  // Extra drivers
  extraDrivers.forEach((drv, di) => {
    notes.push({ userId: drv.userId, title: 'DEMO trip assigned', body: `Trip DEMO-TRP-${pad(100 + di + 1)}: ${EXTRA_ROUTES[di][0]} → ${EXTRA_ROUTES[di][1]}`, type: NotificationType.TRIP_ASSIGNED });
  });
  await prisma.notification.createMany({ data: notes });
  count('notifications', notes.length);

  // Organization settings (created only if missing, never overwritten) ----
  const settings = await prisma.organizationSettings.findUnique({ where: { id: 1 } });
  if (!settings) {
    await prisma.organizationSettings.create({ data: { id: 1, name: 'DEMO FleetTrack Logistics' } });
    count('organizationSettings');
  }

  // Summary -----------------------------------------------------------------
  console.log('\nDemo data seeded:');
  for (const [k, v] of Object.entries(tally)) console.log(`  ${k.padEnd(24)} ${v}`);
  console.log('\nLogin phones (OTP):');
  console.log('  SUPER_ADMIN  9900000001   MANAGER  9900000002   ACCOUNTANT  9900000003');
  console.log('  DRIVER (orig) 9900000011 … 9900000016   DRIVER (extra) 9900000051 … 9900000056');
  console.log('  PARTNER      9900000021, 9900000022');
  console.log('  VENDOR       9900000031 (vendor portal – Sai Roadlines)');
}

async function main(): Promise<void> {
  const reset = process.argv.includes('--reset');
  const existing = await prisma.user.count({ where: { phone: { startsWith: PHONE_PREFIX } } });
  if (reset) {
    await resetDemo();
    console.log('Removed existing DEMO rows.');
  } else if (existing > 0) {
    console.log(`Demo data already present (${existing} demo users). Re-run with --reset to rebuild it.`);
    return;
  }
  await seed();
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
