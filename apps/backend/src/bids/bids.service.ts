import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { BidStatus, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { availableVehicleWhere, openRouteWhere } from '../partner/availability.js';
import { CreateBidDto } from './dto/create-bid.dto.js';
import { ReviewBidDto } from './dto/review-bid.dto.js';

const driverSelect = {
  licenseNumber: true,
  user: { select: { name: true, phone: true } },
} satisfies Prisma.DriverProfileSelect;

const partnerBidSelect = {
  id: true,
  amount: true,
  note: true,
  status: true,
  rejectionNote: true,
  createdAt: true,
  vehicle: {
    select: { id: true, registrationNumber: true, assignedDriver: { select: driverSelect } },
  },
  booking: {
    select: {
      id: true,
      bookingNumber: true,
      pickupLocation: true,
      dropLocation: true,
      driver: { select: driverSelect },
      vehicle: { select: { assignedDriver: { select: driverSelect } } },
    },
  },
} satisfies Prisma.BidSelect;

type RawPartnerBid = Prisma.BidGetPayload<{ select: typeof partnerBidSelect }>;

function toPartnerBid({ vehicle, booking, ...bid }: RawPartnerBid) {
  const driver = booking
    ? (booking.driver ?? booking.vehicle?.assignedDriver ?? null)
    : (vehicle?.assignedDriver ?? null);

  return {
    ...bid,
    vehicle: vehicle && { id: vehicle.id, registrationNumber: vehicle.registrationNumber },
    booking: booking && {
      id: booking.id,
      bookingNumber: booking.bookingNumber,
      pickupLocation: booking.pickupLocation,
      dropLocation: booking.dropLocation,
    },
    driver:
      bid.status === BidStatus.ACCEPTED && driver
        ? { name: driver.user.name, phone: driver.user.phone, licenseNumber: driver.licenseNumber }
        : null,
  };
}

const adminBidSelect = {
  ...partnerBidSelect,
  partner: { select: { id: true, name: true, phone: true } },
  reviewedAt: true,
} satisfies Prisma.BidSelect;

@Injectable()
export class BidsService {
  constructor(private readonly prisma: PrismaService) {}

  async place(partnerId: string, dto: CreateBidDto) {
    if (Boolean(dto.vehicleId) === Boolean(dto.bookingId)) {
      throw new BadRequestException('Choose exactly one vehicle or route to bid on');
    }

    const target = dto.vehicleId
      ? await this.prisma.vehicle.findFirst({ where: { AND: [{ id: dto.vehicleId }, availableVehicleWhere()] } })
      : await this.prisma.booking.findFirst({ where: { AND: [{ id: dto.bookingId }, openRouteWhere()] } });

    if (!target) {
      throw new NotFoundException(dto.vehicleId ? 'Vehicle is not available for bidding' : 'Route is not open for bidding');
    }

    const pending = await this.prisma.bid.findFirst({
      where: {
        partnerId,
        status: BidStatus.PENDING,
        ...(dto.vehicleId ? { vehicleId: dto.vehicleId } : { bookingId: dto.bookingId }),
      },
      select: { id: true },
    });
    if (pending) throw new ConflictException('You already have a pending bid on this');

    const created = await this.prisma.bid.create({
      data: {
        partnerId,
        vehicleId: dto.vehicleId ?? null,
        bookingId: dto.bookingId ?? null,
        amount: dto.amount,
        note: dto.note?.trim() || null,
      },
      select: partnerBidSelect,
    });
    return toPartnerBid(created);
  }

  async listForPartner(partnerId: string) {
    const bids = await this.prisma.bid.findMany({
      where: { partnerId },
      select: partnerBidSelect,
      orderBy: { createdAt: 'desc' },
    });
    return bids.map(toPartnerBid);
  }

  listAll(status?: BidStatus) {
    return this.prisma.bid.findMany({
      where: status ? { status } : undefined,
      select: adminBidSelect,
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    });
  }

  async review(bidId: string, reviewerId: string, dto: ReviewBidDto) {
    const bid = await this.prisma.bid.findUnique({
      where: { id: bidId },
      select: { id: true, status: true, vehicleId: true, bookingId: true },
    });
    if (!bid) throw new NotFoundException('Bid not found');
    if (bid.status !== BidStatus.PENDING) throw new ConflictException('This bid has already been reviewed');

    const rejectionNote = dto.status === BidStatus.REJECTED ? dto.rejectionNote?.trim() || null : null;

    return this.prisma.$transaction(async (tx) => {
      if (dto.status === BidStatus.ACCEPTED) {
        const stillOpen = bid.vehicleId
          ? await tx.vehicle.findFirst({ where: { AND: [{ id: bid.vehicleId }, availableVehicleWhere()] }, select: { id: true } })
          : await tx.booking.findFirst({ where: { AND: [{ id: bid.bookingId! }, openRouteWhere()] }, select: { id: true } });
        if (!stillOpen) throw new ConflictException('This vehicle or route is no longer available');
      }

      const updated = await tx.bid.update({
        where: { id: bidId },
        data: {
          status: dto.status,
          rejectionNote,
          reviewedById: reviewerId,
          reviewedAt: new Date(),
        },
        select: adminBidSelect,
      });

      if (dto.status === BidStatus.ACCEPTED) {
        await tx.bid.updateMany({
          where: {
            id: { not: bidId },
            status: BidStatus.PENDING,
            ...(bid.vehicleId ? { vehicleId: bid.vehicleId } : { bookingId: bid.bookingId }),
          },
          data: {
            status: BidStatus.REJECTED,
            rejectionNote: 'Another bid was accepted',
            reviewedById: reviewerId,
            reviewedAt: new Date(),
          },
        });
      }

      return updated;
    });
  }
}
