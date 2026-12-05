import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { UserRole, UserStatus, DriverStatus, VehicleStatus, PartyStatus } from '../src/generated/prisma/enums.js';

const connectionString = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!connectionString) throw new Error('DATABASE_URL not set');
const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('🌱 Seeding FleetTrack...');

  // ── Admin users ────────────────────────────────────────────────────────────
  const admin = await prisma.user.upsert({
    where: { phone: '9900000001' },
    update: {},
    create: {
      name: 'Karthik Alkatte',
      phone: '9900000001',
      email: 'admin@delmoc.com',
      role: UserRole.SUPER_ADMIN,
      status: UserStatus.ACTIVE,
    },
  });

  const manager = await prisma.user.upsert({
    where: { phone: '9900000002' },
    update: {},
    create: {
      name: 'Ravi Kumar',
      phone: '9900000002',
      email: 'manager@delmoc.com',
      role: UserRole.MANAGER,
      status: UserStatus.ACTIVE,
    },
  });

  await prisma.user.upsert({
    where: { phone: '9900000003' },
    update: {},
    create: {
      name: 'Priya Sharma',
      phone: '9900000003',
      email: 'accounts@delmoc.com',
      role: UserRole.ACCOUNTANT,
      status: UserStatus.ACTIVE,
    },
  });

  console.log('  ✓ Admin users');

  // ── Organisation settings ──────────────────────────────────────────────────
  const existingOrg = await prisma.organizationSettings.findFirst();
  if (!existingOrg) {
    await prisma.organizationSettings.create({
      data: { name: 'DelMoc Logistics Pvt Ltd', tagline: 'Fleet intelligence' },
    });
  }

  console.log('  ✓ Organisation settings');

  // ── Driver users + profiles ────────────────────────────────────────────────
  const driversData = [
    { phone: '9900000010', name: 'Ramesh Nair',    license: 'KA01-20180001', emp: 'DRV-001' },
    { phone: '9900000011', name: 'Suresh Pillai',  license: 'KA01-20190002', emp: 'DRV-002' },
    { phone: '9900000012', name: 'Mahesh Reddy',   license: 'TN05-20170003', emp: 'DRV-003' },
    { phone: '9900000013', name: 'Dinesh Verma',   license: 'MH02-20200004', emp: 'DRV-004' },
    { phone: '9900000014', name: 'Ganesh Kumar',   license: 'KA03-20160005', emp: 'DRV-005' },
  ];

  const driverProfiles: { id: string }[] = [];

  for (const d of driversData) {
    const user = await prisma.user.upsert({
      where: { phone: d.phone },
      update: {},
      create: {
        name: d.name,
        phone: d.phone,
        role: UserRole.DRIVER,
        status: UserStatus.ACTIVE,
      },
    });
    const profile = await prisma.driverProfile.upsert({
      where: { userId: user.id },
      update: {},
      create: {
        userId: user.id,
        employeeCode: d.emp,
        licenseNumber: d.license,
        licenseExpiry: new Date('2027-12-31'),
        status: DriverStatus.ACTIVE,
      },
    });
    driverProfiles.push(profile);
  }

  console.log('  ✓ Drivers');

  // ── Vehicles ───────────────────────────────────────────────────────────────
  const vehiclesData = [
    { reg: 'KA01AB1234', make: 'Tata',       model: 'LPT 1613'   },
    { reg: 'KA02CD5678', make: 'Ashok',      model: 'Lynx 1415'  },
    { reg: 'KA03EF9012', make: 'Eicher',     model: 'Pro 3015'   },
    { reg: 'KA04GH3456', make: 'Tata',       model: 'Ultra 1518' },
    { reg: 'MH01IJ7890', make: 'BharatBenz', model: '1217C'      },
    { reg: 'TN02KL2345', make: 'Volvo',      model: 'FMX 440'    },
  ];

  const vehicles: { id: string }[] = [];

  for (let i = 0; i < vehiclesData.length; i++) {
    const v = vehiclesData[i];
    const existing = await prisma.vehicle.findFirst({ where: { registrationNumber: v.reg } });
    if (existing) {
      vehicles.push(existing);
      continue;
    }
    const vehicle = await prisma.vehicle.create({
      data: {
        registrationNumber: v.reg,
        make: v.make,
        model: v.model,
        status: VehicleStatus.ACTIVE,
        currentOdometer: 45000 + i * 7800,
        ...(i < driverProfiles.length ? {
          assignedDriver: { connect: { id: driverProfiles[i].id } },
        } : {}),
      },
    });
    vehicles.push(vehicle);
  }

  console.log('  ✓ Vehicles');

  // ── Customers ──────────────────────────────────────────────────────────────
  const customersData = [
    { name: 'Infosys BPO Ltd',     contact: 'Anand Mehta',  phone: '9811001100', city: 'Bengaluru', gstin: '29AABCI1234F1Z2' },
    { name: 'Wipro Logistics',     contact: 'Sunita Rao',   phone: '9822002200', city: 'Pune',      gstin: '27AABCW1234G1Z3' },
    { name: 'Mahindra Logistics',  contact: 'Rajesh Joshi', phone: '9833003300', city: 'Mumbai',    gstin: '27AABCM1234H1Z4' },
    { name: 'Reliance Retail Ltd', contact: 'Deepika Nair', phone: '9844004400', city: 'Chennai',   gstin: '33AABCR1234I1Z5' },
  ];

  for (const c of customersData) {
    const existing = await prisma.customer.findFirst({ where: { name: c.name } });
    if (!existing) {
      await prisma.customer.create({
        data: { name: c.name, contactPerson: c.contact, phone: c.phone, city: c.city, gstin: c.gstin, creditDays: 30, status: PartyStatus.ACTIVE },
      });
    }
  }

  console.log('  ✓ Customers');

  // ── Vendor / Supplier ──────────────────────────────────────────────────────
  const vendorUser = await prisma.user.upsert({
    where: { phone: '9900000031' },
    update: {},
    create: {
      name: 'Venkat Transports',
      phone: '9900000031',
      email: 'vendor@venkat.com',
      role: UserRole.VENDOR,
      status: UserStatus.ACTIVE,
    },
  });

  await prisma.supplier.upsert({
    where: { vendorCode: 'VEN-001' },
    update: {},
    create: {
      name: 'Venkat Transports Pvt Ltd',
      category: 'Transport',
      contactPerson: 'Venkat Rao',
      phone: '9900000031',
      email: 'vendor@venkat.com',
      gstin: '29AABCV1234J1Z6',
      pan: 'AABCV1234J',
      address: '22, Transport Nagar, Ring Road',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: '560023',
      vendorCode: 'VEN-001',
      creditDays: 15,
      status: PartyStatus.ACTIVE,
      linkedUserId: vendorUser.id,
    },
  });

  // Second vendor (marketplace supplier, no portal login yet)
  await prisma.supplier.upsert({
    where: { vendorCode: 'VEN-002' },
    update: {},
    create: {
      name: 'Sri Sai Carriers',
      category: 'Transport',
      contactPerson: 'Srinivas Murthy',
      phone: '9988776655',
      email: 'supplier@srisai.com',
      gstin: '29AABCS1234K1Z7',
      pan: 'AABCS1234K',
      address: '45, Industrial Layout, Rajajinagar',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: '560010',
      vendorCode: 'VEN-002',
      creditDays: 30,
      status: PartyStatus.ACTIVE,
    },
  });

  console.log('  ✓ Vendors / Suppliers');

  // ── Locations ──────────────────────────────────────────────────────────────
  const locationNames = ['Peenya Industrial Area', 'Whitefield Depot', 'Chennai Port', 'Pune Warehouse'];
  for (const name of locationNames) {
    const existing = await prisma.location.findFirst({ where: { name } });
    if (!existing) {
      await prisma.location.create({ data: { name } });
    }
  }

  console.log('  ✓ Locations');

  // ── Sample trips ───────────────────────────────────────────────────────────
  const tripSeeds = [
    { num: 'FT-2026-0001', from: 'Peenya Industrial Area', to: 'Chennai Port',   status: 'COMPLETED', dIdx: 0, vIdx: 0 },
    { num: 'FT-2026-0002', from: 'Whitefield Depot',       to: 'Pune Warehouse', status: 'COMPLETED', dIdx: 1, vIdx: 1 },
    { num: 'FT-2026-0003', from: 'Peenya Industrial Area', to: 'Pune Warehouse', status: 'IN_PROGRESS', dIdx: 2, vIdx: 2 },
    { num: 'FT-2026-0004', from: 'Chennai Port',           to: 'Whitefield Depot', status: 'CREATED', dIdx: 3, vIdx: 3 },
    { num: 'FT-2026-0005', from: 'Pune Warehouse',         to: 'Chennai Port',   status: 'CREATED',  dIdx: 4, vIdx: 4 },
  ];

  for (const t of tripSeeds) {
    const existing = await prisma.trip.findFirst({ where: { tripNumber: t.num } });
    if (!existing) {
      await prisma.trip.create({
        data: {
          tripNumber: t.num,
          startLocation: t.from,
          endLocation: t.to,
          status: t.status as never,
          driverId: driverProfiles[t.dIdx].id,
          vehicleId: vehicles[t.vIdx].id,
          createdById: manager.id,
          scheduledDate: new Date(Date.now() - t.dIdx * 86400000),
          startedAt: t.status !== 'CREATED' ? new Date(Date.now() - t.dIdx * 86400000) : undefined,
          completedAt: t.status === 'COMPLETED' ? new Date(Date.now() - (t.dIdx - 1) * 86400000) : undefined,
          startOdometer: 45000 + t.dIdx * 7800,
          endOdometer: t.status === 'COMPLETED' ? 45000 + t.dIdx * 7800 + 450 : undefined,
          totalDistanceKm: t.status === 'COMPLETED' ? 450 : undefined,
          freightCharges: 28000 + t.dIdx * 3500,
        },
      });
    }
  }

  console.log('  ✓ Sample trips');

  console.log('\n✅ Seed complete!\n');
  console.log('Login credentials (OTP sent to backend console):');
  console.log('  Super Admin  → 9900000001');
  console.log('  Manager      → 9900000002');
  console.log('  Accountant   → 9900000003');
  console.log('  Vendor       → 9900000031');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
