import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { MarketBidStatus, RequirementStatus, UserRole } from '../generated/prisma/client.js';
import { createWithNumber } from '../common/numbering.js';
import type { AuthUser } from '../common/roles.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AwardBidDto } from './dto/award-bid.dto.js';
import { CreateRequirementDto } from './dto/create-requirement.dto.js';
import { SubmitBidDto } from './dto/submit-bid.dto.js';

const requirementFields = {
  id: true,
  requirementNumber: true,
  fromLocation: true,
  toLocation: true,
  vehicleType: true,
  capacity: true,
  loadingDate: true,
  reportingTime: true,
  quantity: true,
  expectedFreight: true,
  instructions: true,
  reference: true,
  status: true,
  createdAt: true,
} as const;

const awardFields = {
  id: true,
  freight: true,
  vehicleNumber: true,
  driverName: true,
  driverPhone: true,
  awardedAt: true,
  supplier: { select: { id: true, name: true, vendorCode: true } },
} as const;

@Injectable()
export class MarketplaceService {
  constructor(private readonly prisma: PrismaService) {}

  listRequirements() {
    return this.prisma.vehicleRequirement.findMany({
      select: {
        ...requirementFields,
        _count: { select: { bids: true } },
        award: { select: awardFields },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createRequirement(dto: CreateRequirementDto, user: AuthUser) {
    return createWithNumber(
      'DLM-REQ',
      async (likePrefix) =>
        (
          await this.prisma.vehicleRequirement.findFirst({
            where: { requirementNumber: { startsWith: likePrefix } },
            orderBy: { requirementNumber: 'desc' },
            select: { requirementNumber: true },
          })
        )?.requirementNumber ?? null,
      (requirementNumber) =>
        this.prisma.vehicleRequirement.create({
          data: {
            requirementNumber,
            fromLocation: dto.fromLocation,
            toLocation: dto.toLocation,
            vehicleType: dto.vehicleType,
            capacity: dto.capacity,
            loadingDate: new Date(dto.loadingDate),
            reportingTime: dto.reportingTime,
            quantity: dto.quantity,
            expectedFreight: dto.expectedFreight,
            instructions: dto.instructions,
            reference: dto.reference,
            createdById: user.id,
          },
          select: requirementFields,
        }),
    );
  }

  async requirementDetail(id: string) {
    const requirement = await this.prisma.vehicleRequirement.findUnique({
      where: { id },
      select: {
        ...requirementFields,
        bids: {
          orderBy: { amount: 'asc' },
          select: {
            id: true,
            amount: true,
            quantity: true,
            vehicleNumber: true,
            availability: true,
            note: true,
            status: true,
            createdAt: true,
            supplier: { select: { id: true, name: true, vendorCode: true } },
          },
        },
        award: { select: awardFields },
      },
    });
    if (!requirement) throw new NotFoundException('Requirement not found');
    return requirement;
  }

  async cancelRequirement(id: string, user: AuthUser) {
    return this.prisma.$transaction(async (tx) => {
      const requirement = await tx.vehicleRequirement.findUnique({ where: { id }, select: { status: true } });
      if (!requirement) throw new NotFoundException('Requirement not found');
      if (requirement.status !== RequirementStatus.OPEN) {
        throw new ConflictException('Only open requirements can be cancelled');
      }
      const updated = await tx.vehicleRequirement.update({
        where: { id },
        data: { status: RequirementStatus.CANCELLED },
        select: requirementFields,
      });
      await tx.auditLog.create({
        data: {
          actorUserId: user.id,
          action: 'MARKET_REQUIREMENT_CANCELLED',
          entityType: 'VehicleRequirement',
          entityId: id,
        },
      });
      return updated;
    });
  }

  async award(id: string, dto: AwardBidDto, user: AuthUser) {
    return this.prisma.$transaction(async (tx) => {
      const requirement = await tx.vehicleRequirement.findUnique({ where: { id }, select: { status: true } });
      if (!requirement) throw new NotFoundException('Requirement not found');
      if (requirement.status !== RequirementStatus.OPEN) {
        throw new ConflictException('This requirement has already been awarded or cancelled');
      }

      const bid = await tx.marketBid.findFirst({ where: { id: dto.bidId, requirementId: id } });
      if (!bid) throw new NotFoundException('Bid not found for this requirement');
      if (bid.status !== MarketBidStatus.SUBMITTED) throw new ConflictException('This bid is no longer open');

      const vehicleNumber = dto.vehicleNumber ?? bid.vehicleNumber;
      if (!vehicleNumber) throw new BadRequestException('Vehicle number is required to award this bid');

      await tx.marketBid.update({ where: { id: bid.id }, data: { status: MarketBidStatus.SELECTED } });
      await tx.marketBid.updateMany({
        where: { requirementId: id, status: MarketBidStatus.SUBMITTED },
        data: { status: MarketBidStatus.NOT_SELECTED },
      });
      await tx.vehicleRequirement.update({ where: { id }, data: { status: RequirementStatus.AWARDED } });

      const award = await tx.marketAward.create({
        data: {
          requirementId: id,
          bidId: bid.id,
          supplierId: bid.supplierId,
          awardedById: user.id,
          freight: bid.amount,
          vehicleNumber,
          driverName: dto.driverName,
          driverPhone: dto.driverPhone,
        },
        select: awardFields,
      });

      await tx.auditLog.create({
        data: {
          actorUserId: user.id,
          action: 'MARKET_REQUIREMENT_AWARDED',
          entityType: 'VehicleRequirement',
          entityId: id,
          metadata: { bidId: bid.id, supplierId: bid.supplierId, amount: bid.amount.toString() },
        },
      });
      return award;
    });
  }

  async openRequirements(user: AuthUser) {
    const supplierId = await this.resolveSupplierId(user);
    const rows = await this.prisma.vehicleRequirement.findMany({
      where: { status: RequirementStatus.OPEN },
      select: {
        ...requirementFields,
        bids: {
          where: { supplierId },
          select: { id: true, amount: true, quantity: true, vehicleNumber: true, availability: true, status: true },
        },
      },
      orderBy: { loadingDate: 'asc' },
    });
    return rows.map(({ bids, ...requirement }) => ({ ...requirement, myBid: bids[0] ?? null }));
  }

  async submitBid(requirementId: string, dto: SubmitBidDto, user: AuthUser) {
    const supplierId = await this.resolveSupplierId(user);

    const requirement = await this.prisma.vehicleRequirement.findUnique({
      where: { id: requirementId },
      select: { status: true, quantity: true },
    });
    if (!requirement) throw new NotFoundException('Requirement not found');
    if (requirement.status !== RequirementStatus.OPEN) {
      throw new ConflictException('Bidding is closed for this requirement');
    }
    if (dto.quantity > requirement.quantity) {
      throw new BadRequestException(`This requirement needs at most ${requirement.quantity} vehicle(s)`);
    }

    const existing = await this.prisma.marketBid.findUnique({
      where: { requirementId_supplierId: { requirementId, supplierId } },
      select: { id: true, status: true },
    });
    if (existing && existing.status !== MarketBidStatus.SUBMITTED) {
      throw new ConflictException('Your bid on this requirement is already decided');
    }

    const data = {
      amount: dto.amount,
      quantity: dto.quantity,
      vehicleNumber: dto.vehicleNumber,
      availability: dto.availability,
      note: dto.note,
      submittedById: user.id,
    };

    return existing
      ? this.prisma.marketBid.update({ where: { id: existing.id }, data, select: bidSelect })
      : this.prisma.marketBid.create({
          data: { ...data, requirementId, supplierId },
          select: bidSelect,
        });
  }

  async myBids(user: AuthUser) {
    const supplierId = await this.resolveSupplierId(user);
    return this.prisma.marketBid.findMany({
      where: { supplierId },
      select: {
        ...bidSelect,
        requirement: { select: { id: true, requirementNumber: true, fromLocation: true, toLocation: true, loadingDate: true, vehicleType: true, status: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async myAwards(user: AuthUser) {
    const supplierId = await this.resolveSupplierId(user);
    return this.prisma.marketAward.findMany({
      where: { supplierId },
      select: {
        ...awardFields,
        requirement: { select: { requirementNumber: true, fromLocation: true, toLocation: true, loadingDate: true, reportingTime: true, vehicleType: true } },
      },
      orderBy: { awardedAt: 'desc' },
    });
  }

  private async resolveSupplierId(user: AuthUser): Promise<string> {
    if (user.role !== UserRole.VENDOR) throw new ForbiddenException('Only vendor accounts can use the supplier marketplace');
    const supplier = await this.prisma.supplier.findUnique({
      where: { linkedUserId: user.id },
      select: { id: true, status: true },
    });
    if (!supplier || supplier.status !== 'ACTIVE') {
      throw new ForbiddenException('No active vendor profile is linked to this account');
    }
    return supplier.id;
  }
}

const bidSelect = {
  id: true,
  amount: true,
  quantity: true,
  vehicleNumber: true,
  availability: true,
  note: true,
  status: true,
  createdAt: true,
  updatedAt: true,
} as const;
