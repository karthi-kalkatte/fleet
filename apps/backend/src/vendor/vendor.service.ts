import { ForbiddenException, Injectable } from '@nestjs/common';
import { TripStatus, UserRole } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { settlementOf, settlementSelect } from '../trips/trip-settlement.js';
import { VendorTripsQueryDto } from './dto/vendor-trips-query.dto.js';

interface AuthUser {
  id: string;
  role: UserRole;
}

export type PodStatus = 'PENDING' | 'UPLOADED' | 'VERIFIED';

export const TRIP_PARTY_INCLUDE = {
  driver: { include: { user: { select: { id: true, name: true, phone: true } } } },
  vehicle: { select: { registrationNumber: true, make: true, model: true } },
  vendor: { select: { id: true, name: true, vendorCode: true } },
} as const;

const SETTLEMENT_INCLUDE = {
  claims: settlementSelect.claims,
  charges: settlementSelect.charges,
  supplierPayments: settlementSelect.supplierPayments,
} as const;

const podStatusOf = (t: { podSubmittedAt: Date | null; podConfirmedAt: Date | null; podDocKey: string | null }): PodStatus => {
  if (t.podConfirmedAt) return 'VERIFIED';
  if (t.podSubmittedAt || t.podDocKey) return 'UPLOADED';
  return 'PENDING';
};

@Injectable()
export class VendorService {
  constructor(private readonly prisma: PrismaService) {}

  async resolveVendorId(user: AuthUser): Promise<string> {
    const supplier = await this.prisma.supplier.findUnique({
      where: { linkedUserId: user.id },
      select: { id: true, status: true },
    });

    if (!supplier || supplier.status !== 'ACTIVE') {
      throw new ForbiddenException('No active vendor profile is linked to this account');
    }

    return supplier.id;
  }

  async listTrips(user: AuthUser, query: VendorTripsQueryDto) {
    const vendorId = await this.resolveVendorId(user);
    const trips = await this.prisma.trip.findMany({
      where: {
        vendorId,
        ...(query.status ? { status: query.status } : {}),
        ...(query.vehicleType ? { vehicleType: query.vehicleType } : {}),
      },
      orderBy: { createdAt: 'desc' },
      include: { ...TRIP_PARTY_INCLUDE, ...SETTLEMENT_INCLUDE },
    });

    return trips.map(({ claims, supplierPayments, charges, ...trip }) => ({
      ...trip,
      ...settlementOf({ ...trip, claims, charges, supplierPayments }),
      podStatus: podStatusOf(trip),
    }));
  }

  async payments(user: AuthUser) {
    const vendorId = await this.resolveVendorId(user);
    const trips = await this.prisma.trip.findMany({
      where: { vendorId, status: { not: TripStatus.CANCELLED } },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        tripNumber: true,
        lrNumber: true,
        status: true,
        startLocation: true,
        endLocation: true,
        scheduledDate: true,
        startedAt: true,
        createdAt: true,
        vehicleType: true,
        podSubmittedAt: true,
        podConfirmedAt: true,
        podDocKey: true,
        vehicle: { select: { registrationNumber: true } },
        ...settlementSelect,
      },
    });

    const rows = trips.map(({ freightCharges, loadingCharges, unloadingCharges, claims, charges, supplierPayments, podSubmittedAt, podConfirmedAt, podDocKey, ...trip }) => ({
      ...trip,
      podStatus: podStatusOf({ podSubmittedAt, podConfirmedAt, podDocKey }),
      ...settlementOf({ freightCharges, loadingCharges, unloadingCharges, claims, charges, supplierPayments }),
    }));

    const totals = rows.reduce(
      (t, r) => ({
        payable: t.payable + r.payable,
        paid: t.paid + r.paid,
        balance: t.balance + r.balance,
      }),
      { payable: 0, paid: 0, balance: 0 },
    );

    return { totals, trips: rows };
  }

  async profile(user: AuthUser) {
    const vendorId = await this.resolveVendorId(user);
    const [supplier, account] = await Promise.all([
      this.prisma.supplier.findUnique({
        where: { id: vendorId },
        select: {
          name: true,
          vendorCode: true,
          contactPerson: true,
          phone: true,
          email: true,
          gstin: true,
          pan: true,
          address: true,
          city: true,
          state: true,
          pincode: true,
          creditDays: true,
          status: true,
        },
      }),
      this.prisma.user.findUnique({ where: { id: user.id }, select: { name: true, phone: true } }),
    ]);
    return { ...supplier, account };
  }

  async summary(user: AuthUser) {
    const vendorId = await this.resolveVendorId(user);
    const trips = await this.prisma.trip.findMany({
      where: { vendorId, status: { not: TripStatus.CANCELLED } },
      select: {
        status: true,
        vehicleId: true,
        lrNumber: true,
        lrDetails: true,
        podDocKey: true,
      },
    });

    const open = trips.filter((t) => t.status !== TripStatus.APPROVED);
    const [claimsPending, payments] = await Promise.all([
      this.prisma.tripClaim.count({
        where: { status: 'PENDING', trip: { vendorId } },
      }),
      this.payments(user),
    ]);

    const money = payments.trips;
    const sum = (pick: (r: (typeof money)[number]) => number) => Math.round(money.reduce((s, r) => s + pick(r), 0) * 100) / 100;

    return {
      totalTrips: trips.length,
      activeTrips: trips.filter((t) => t.status === TripStatus.IN_PROGRESS || t.status === TripStatus.CREATED).length,
      completedTrips: trips.filter((t) => t.status === TripStatus.COMPLETED || t.status === TripStatus.APPROVED).length,
      totalVehicles: new Set(trips.map((t) => t.vehicleId)).size,
      lrPending: open.filter((t) => !t.lrNumber || !t.lrDetails).length,
      podPending: open.filter((t) => !t.podDocKey && t.status !== TripStatus.CREATED).length,
      claimsPending,
      totalFreight: sum((r) => r.freight),
      advanceReceived: sum((r) => r.paid),
      additionalCharges: sum((r) => r.additional),
      balanceDue: payments.totals.balance,
    };
  }
}
