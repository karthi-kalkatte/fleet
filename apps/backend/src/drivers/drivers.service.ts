import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  DriverDocumentStatus,
  DriverDocumentType,
  ProfileChangeRequestStatus,
  DriverStatus,
  UserRole,
  UserStatus,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { S3StorageService } from '../storage/s3-storage.service.js';
import { CreateDriverDto } from './dto/create-driver.dto.js';
import { UpdateDriverDto } from './dto/update-driver.dto.js';
import { CreateDriverDocumentUploadDto } from './dto/create-driver-document-upload.dto.js';
import { CreateDriverDocumentDto } from './dto/create-driver-document.dto.js';
import { CreateProfileChangeRequestDto } from './dto/create-profile-change-request.dto.js';

@Injectable()
export class DriversService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: S3StorageService,
  ) {}

  private handleDatabaseError(error: unknown): never {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2002'
    ) {
      throw new ConflictException(
        'Phone, employee code or licence number already exists',
      );
    }
    throw error;
  }

  async create(dto: CreateDriverDto) {
    try {
      return await this.prisma.user.create({
        data: {
          name: dto.name,
          phone: dto.phone,
          role: UserRole.DRIVER,
          status: UserStatus.ACTIVE,
          driverProfile: {
            create: {
              employeeCode: dto.employeeCode,
              licenseNumber: dto.licenseNumber,
              licenseExpiry: new Date(dto.licenseExpiry),
              emergencyContact: dto.emergencyContact,
              address: dto.address,
            },
          },
        },
        select: {
          id: true,
          name: true,
          phone: true,
          role: true,
          status: true,
          driverProfile: true,
          createdAt: true,
        },
      });
    } catch (error) {
      this.handleDatabaseError(error);
    }
  }

  async findAll() {
    return this.prisma.driverProfile.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            phone: true,
            status: true,
          },
        },
      },
    });
  }

  async getOverview(id: string) {
    const driver = await this.prisma.driverProfile.findUnique({
      where: { id },
      include: {
        user: {
          select: { id: true, name: true, phone: true, status: true },
        },
        assignedVehicles: true,
      },
    });

    if (!driver) throw new NotFoundException('Driver not found');

    const [
      tripCount,
      completedTripCount,
      tripDistance,
      trips,
      attendanceCounts,
      attendance,
      leaveRequests,
      compensations,
      payrollEntries,
      payrollTotals,
      paymentTotals,
      advances,
      advanceTotals,
      fuelCounts,
      fuelTotals,
      tripFuelTotals,
      fuelEntries,
      expenseCounts,
      expenseTotals,
      expenses,
    ] = await Promise.all([
      this.prisma.trip.count({ where: { driverId: id } }),
      this.prisma.trip.count({
        where: { driverId: id, status: 'COMPLETED' },
      }),
      this.prisma.trip.aggregate({
        where: { driverId: id, status: 'COMPLETED' },
        _sum: { totalDistanceKm: true },
      }),
      this.prisma.trip.findMany({
        where: { driverId: id },
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: {
          vehicle: {
            select: {
              id: true,
              registrationNumber: true,
              make: true,
              model: true,
            },
          },
        },
      }),
      this.prisma.driverAttendance.groupBy({
        by: ['status'],
        where: { driverId: id },
        _count: { _all: true },
      }),
      this.prisma.driverAttendance.findMany({
        where: { driverId: id },
        orderBy: { attendanceDate: 'desc' },
        take: 30,
      }),
      this.prisma.leaveRequest.findMany({
        where: { driverId: id },
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: {
          reviewedBy: { select: { id: true, name: true } },
        },
      }),
      this.prisma.driverCompensation.findMany({
        where: { driverId: id },
        orderBy: { effectiveFrom: 'desc' },
        take: 10,
      }),
      this.prisma.payrollEntry.findMany({
        where: { driverId: id },
        orderBy: [
          { payrollPeriod: { year: 'desc' } },
          { payrollPeriod: { month: 'desc' } },
        ],
        take: 6,
        include: {
          payrollPeriod: {
            select: { year: true, month: true, status: true },
          },
          compensation: {
            select: { basis: true, amount: true, currency: true },
          },
          payments: { orderBy: { paidAt: 'desc' } },
        },
      }),
      this.prisma.payrollEntry.aggregate({
        where: { driverId: id },
        _sum: { netAmount: true },
        _count: { _all: true },
      }),
      this.prisma.driverPayment.aggregate({
        where: { payrollEntry: { driverId: id } },
        _sum: { amount: true },
        _count: { _all: true },
      }),
      this.prisma.driverAdvance.findMany({
        where: { driverId: id },
        orderBy: { grantedAt: 'desc' },
        take: 10,
        include: {
          repayments: { orderBy: { createdAt: 'desc' } },
        },
      }),
      this.prisma.advanceRepayment.aggregate({
        where: { advance: { driverId: id } },
        _sum: { amount: true },
      }),
      this.prisma.fuelEntry.groupBy({
        by: ['status'],
        where: { driverId: id },
        _count: { _all: true },
      }),
      this.prisma.fuelEntry.aggregate({
        where: { driverId: id, status: 'APPROVED' },
        _sum: { totalCost: true, volumeLiters: true },
      }),
      this.prisma.fuelEntry.groupBy({
        by: ['tripId'],
        where: { driverId: id, status: 'APPROVED' },
        _sum: { totalCost: true, volumeLiters: true },
        _count: { _all: true },
      }),
      this.prisma.fuelEntry.findMany({
        where: { driverId: id },
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: {
          trip: { select: { id: true, tripNumber: true } },
          vehicle: { select: { id: true, registrationNumber: true } },
        },
      }),
      this.prisma.expense.groupBy({
        by: ['status'],
        where: { trip: { driverId: id } },
        _count: { _all: true },
        _sum: { amount: true },
      }),
      this.prisma.expense.aggregate({
        where: { trip: { driverId: id }, status: 'APPROVED' },
        _sum: { amount: true },
      }),
      this.prisma.expense.findMany({
        where: { trip: { driverId: id } },
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: {
          trip: {
            select: {
              id: true,
              tripNumber: true,
              startLocation: true,
              endLocation: true,
            },
          },
        },
      }),
    ]);

    const totalAdvanceAmount = advances.reduce(
      (sum, advance) => sum + Number(advance.amount),
      0,
    );
    const recentAdvanceRepayments = advances.reduce(
      (sum, advance) =>
        sum +
        advance.repayments.reduce(
          (repaymentSum, repayment) => repaymentSum + Number(repayment.amount),
          0,
        ),
      0,
    );
    const fuelPerformanceTrips = tripFuelTotals.length
      ? await this.prisma.trip.findMany({
          where: {
            id: { in: tripFuelTotals.map((item) => item.tripId) },
            driverId: id,
            status: 'COMPLETED',
          },
          select: {
            id: true,
            tripNumber: true,
            totalDistanceKm: true,
            completedAt: true,
            createdAt: true,
          },
        })
      : [];
    const fuelPerformanceTripIds = new Set(
      fuelPerformanceTrips.map((trip) => trip.id),
    );
    const fuelLitres = tripFuelTotals.reduce(
      (sum, item) =>
        sum +
        (fuelPerformanceTripIds.has(item.tripId)
          ? Number(item._sum.volumeLiters ?? 0)
          : 0),
      0,
    );
    const fuelDistanceKm = fuelPerformanceTrips.reduce(
      (sum, trip) => sum + Number(trip.totalDistanceKm ?? 0),
      0,
    );
    const latestFuelTrip = [...fuelPerformanceTrips].sort(
      (a, b) =>
        (b.completedAt?.getTime() ?? b.createdAt.getTime()) -
        (a.completedAt?.getTime() ?? a.createdAt.getTime()),
    )[0];
    const latestFuelTripLitres = latestFuelTrip
      ? Number(
          tripFuelTotals.find((item) => item.tripId === latestFuelTrip.id)?._sum
            .volumeLiters ?? 0,
        )
      : 0;
    const latestFuelTripDistanceKm = Number(
      latestFuelTrip?.totalDistanceKm ?? 0,
    );

    return {
      driver,
      summary: {
        tripCount,
        completedTripCount,
        completedDistanceKm: tripDistance._sum.totalDistanceKm ?? 0,
        attendance: attendanceCounts,
        payrollEntryCount: payrollTotals._count._all,
        payrollNetAmount: payrollTotals._sum.netAmount ?? 0,
        recordedPaymentCount: paymentTotals._count._all,
        recordedPaymentAmount: paymentTotals._sum.amount ?? 0,
        advancePrincipalInRecentRecords: totalAdvanceAmount,
        repaymentsInRecentAdvanceRecords: recentAdvanceRepayments,
        totalAdvanceRepayments: advanceTotals._sum.amount ?? 0,
        fuel: {
          approvedPurchaseCost: fuelTotals._sum.totalCost ?? 0,
          approvedLitres: fuelTotals._sum.volumeLiters ?? 0,
          countsByStatus: fuelCounts,
        },
        fuelEfficiencyKmPerLiter:
          fuelLitres > 0
            ? Math.round((fuelDistanceKm / fuelLitres) * 100) / 100
            : null,
        latestFuelTrip: latestFuelTrip
          ? {
              tripNumber: latestFuelTrip.tripNumber,
              distanceKm: latestFuelTripDistanceKm,
              fuelLitres: latestFuelTripLitres,
              kmPerLiter:
                latestFuelTripDistanceKm > 0 && latestFuelTripLitres > 0
                  ? Math.round(
                      (latestFuelTripDistanceKm / latestFuelTripLitres) * 100,
                    ) / 100
                  : null,
            }
          : null,
        expenses: {
          approvedAmount: expenseTotals._sum.amount ?? 0,
          countsByStatus: expenseCounts,
        },
      },
      trips,
      fuelByTrip: tripFuelTotals.map((item) => ({
        tripId: item.tripId,
        approvedLitres: item._sum.volumeLiters ?? 0,
        approvedPurchaseCost: item._sum.totalCost ?? 0,
        entryCount: item._count._all,
      })),
      attendance,
      leaveRequests,
      compensations,
      payrollEntries,
      advances,
      fuelEntries,
      expenses,
    };
  }

  async findOne(id: string) {
    const driver = await this.prisma.driverProfile.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            phone: true,
            status: true,
          },
        },
        assignedVehicles: true,
      },
    });

    if (!driver) {
      throw new NotFoundException('Driver not found');
    }

    return driver;
  }

  async update(id: string, dto: UpdateDriverDto) {
    await this.findOne(id);

    const { name, phone, status, licenseExpiry, ...profileFields } = dto;

    try {
      return await this.prisma.$transaction(async (tx) => {
        const profile = await tx.driverProfile.update({
          where: { id },
          data: {
            ...profileFields,
            ...(licenseExpiry
              ? { licenseExpiry: new Date(licenseExpiry) }
              : {}),
            ...(status ? { status } : {}),
          },
        });

        if (name !== undefined || phone !== undefined || status !== undefined) {
          await tx.user.update({
            where: { id: profile.userId },
            data: {
              ...(name !== undefined ? { name } : {}),
              ...(phone !== undefined ? { phone } : {}),
              ...(status
                ? {
                    status:
                      status === DriverStatus.ACTIVE
                        ? UserStatus.ACTIVE
                        : status === DriverStatus.INACTIVE
                          ? UserStatus.INACTIVE
                          : UserStatus.SUSPENDED,
                  }
                : {}),
            },
          });
        }

        return tx.driverProfile.findUnique({
          where: { id },
          include: {
            user: {
              select: {
                id: true,
                name: true,
                phone: true,
                status: true,
              },
            },
          },
        });
      });
    } catch (error) {
      this.handleDatabaseError(error);
    }
  }

  private async getActiveDriverProfile(userId: string) {
    const profile = await this.prisma.driverProfile.findUnique({
      where: { userId },
      select: { id: true, status: true },
    });

    if (!profile || profile.status !== DriverStatus.ACTIVE) {
      throw new ForbiddenException('An active driver profile is required');
    }

    return profile;
  }

  async getMyProfile(userId: string) {
    const profile = await this.getActiveDriverProfile(userId);
    return this.prisma.driverProfile.findUniqueOrThrow({
      where: { id: profile.id },
      include: {
        user: { select: { name: true, phone: true } },
        documents: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            type: true,
            fileName: true,
            contentType: true,
            sizeBytes: true,
            expiresAt: true,
            status: true,
            reviewedAt: true,
            rejectionReason: true,
            createdAt: true,
          },
        },
        profileChangeRequests: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            requestedChanges: true,
            status: true,
            reviewedAt: true,
            reviewNote: true,
            createdAt: true,
          },
        },
      },
    });
  }

  async createMyDocumentUploadUrl(
    userId: string,
    dto: CreateDriverDocumentUploadDto,
  ) {
    const profile = await this.getActiveDriverProfile(userId);
    return this.storage.createDriverDocumentUploadUrl(
      profile.id,
      dto.contentType,
      dto.sizeBytes,
    );
  }

  async createMyDocument(userId: string, dto: CreateDriverDocumentDto) {
    const profile = await this.getActiveDriverProfile(userId);
    if (
      dto.type === DriverDocumentType.PROFILE_PHOTO &&
      !dto.contentType.startsWith('image/')
    ) {
      throw new BadRequestException('Profile photos must be image files');
    }
    await this.storage.assertDriverDocumentObject(
      dto.storageKey,
      profile.id,
      dto.contentType,
      dto.sizeBytes,
    );

    const document = await this.prisma.driverDocument.create({
      data: {
        driverId: profile.id,
        type: dto.type,
        storageKey: dto.storageKey,
        fileName: dto.fileName,
        contentType: dto.contentType,
        sizeBytes: dto.sizeBytes,
        ...(dto.expiresAt ? { expiresAt: new Date(dto.expiresAt) } : {}),
      },
      select: {
        id: true,
        type: true,
        fileName: true,
        contentType: true,
        sizeBytes: true,
        expiresAt: true,
        status: true,
        createdAt: true,
      },
    });

    return document;
  }

  async createMyProfileChangeRequest(
    userId: string,
    dto: CreateProfileChangeRequestDto,
  ) {
    const profile = await this.getActiveDriverProfile(userId);
    const requestedChanges = Object.fromEntries(
      Object.entries(dto)
        .filter(([, value]) => value !== undefined && value !== null)
        .map(([key, value]) => [
          key,
          typeof value === 'string' ? value.trim() : value,
        ]),
    );

    if (Object.keys(requestedChanges).length === 0) {
      throw new BadRequestException('Provide at least one profile change');
    }

    if (
      ('name' in requestedChanges && !requestedChanges.name) ||
      ('phone' in requestedChanges && !requestedChanges.phone)
    ) {
      throw new BadRequestException('Name and phone cannot be empty');
    }

    return this.prisma.driverProfileChangeRequest.create({
      data: {
        driverId: profile.id,
        requestedChanges,
      },
      select: {
        id: true,
        requestedChanges: true,
        status: true,
        createdAt: true,
      },
    });
  }

  async findDriverDocuments(driverId: string) {
    await this.findOne(driverId);
    const documents = await this.prisma.driverDocument.findMany({
      where: { driverId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        type: true,
        fileName: true,
        contentType: true,
        sizeBytes: true,
        expiresAt: true,
        status: true,
        reviewedAt: true,
        rejectionReason: true,
        createdAt: true,
      },
    });
    return documents;
  }

  async getDriverDocumentDownloadUrl(documentId: string) {
    const document = await this.prisma.driverDocument.findUnique({
      where: { id: documentId },
      select: { storageKey: true },
    });
    if (!document) throw new NotFoundException('Driver document not found');

    return {
      downloadUrl: await this.storage.createDriverDocumentDownloadUrl(
        document.storageKey,
      ),
      expiresIn: 300,
    };
  }

  async getMyDriverDocumentDownloadUrl(documentId: string, userId: string) {
    const profile = await this.getActiveDriverProfile(userId);
    const document = await this.prisma.driverDocument.findFirst({
      where: { id: documentId, driverId: profile.id },
      select: { storageKey: true },
    });
    if (!document) throw new NotFoundException('Driver document not found');

    return {
      downloadUrl: await this.storage.createDriverDocumentDownloadUrl(
        document.storageKey,
      ),
      expiresIn: 300,
    };
  }

  async reviewDriverDocument(
    documentId: string,
    status: DriverDocumentStatus,
    rejectionReason: string | undefined,
    reviewerId: string,
  ) {
    if (status === DriverDocumentStatus.PENDING) {
      throw new BadRequestException('A document review must approve or reject');
    }
    if (status === DriverDocumentStatus.REJECTED && !rejectionReason?.trim()) {
      throw new BadRequestException('A rejection reason is required');
    }

    return this.prisma.$transaction(async (tx) => {
      const document = await tx.driverDocument.findUnique({
        where: { id: documentId },
        select: { id: true, driverId: true, type: true },
      });
      if (!document) throw new NotFoundException('Driver document not found');

      const result = await tx.driverDocument.updateMany({
        where: { id: documentId, status: DriverDocumentStatus.PENDING },
        data: {
          status,
          reviewedById: reviewerId,
          reviewedAt: new Date(),
          rejectionReason:
            status === DriverDocumentStatus.REJECTED
              ? rejectionReason!.trim()
              : null,
        },
      });
      if (result.count !== 1) {
        throw new ConflictException('Only pending documents can be reviewed');
      }

      await tx.auditLog.create({
        data: {
          actorUserId: reviewerId,
          action:
            status === DriverDocumentStatus.APPROVED
              ? 'DRIVER_DOCUMENT_APPROVED'
              : 'DRIVER_DOCUMENT_REJECTED',
          entityType: 'DriverDocument',
          entityId: documentId,
          metadata: {
            driverId: document.driverId,
            documentType: document.type,
          },
        },
      });

      return tx.driverDocument.findUniqueOrThrow({
        where: { id: documentId },
        select: {
          id: true,
          type: true,
          fileName: true,
          status: true,
          reviewedAt: true,
          rejectionReason: true,
        },
      });
    });
  }

  async findProfileChangeRequests(driverId: string) {
    await this.findOne(driverId);
    return this.prisma.driverProfileChangeRequest.findMany({
      where: { driverId },
      orderBy: { createdAt: 'desc' },
      include: {
        reviewedBy: { select: { id: true, name: true } },
      },
    });
  }

  async reviewProfileChangeRequest(
    driverId: string,
    requestId: string,
    status: ProfileChangeRequestStatus,
    reviewNote: string | undefined,
    reviewerId: string,
  ) {
    if (status === ProfileChangeRequestStatus.PENDING) {
      throw new BadRequestException('A request review must approve or reject');
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const request = await tx.driverProfileChangeRequest.findFirst({
          where: { id: requestId, driverId },
        });
        if (!request) {
          throw new NotFoundException('Profile change request not found');
        }
        if (request.status !== ProfileChangeRequestStatus.PENDING) {
          throw new ConflictException('Only pending requests can be reviewed');
        }

        const result = await tx.driverProfileChangeRequest.updateMany({
          where: {
            id: requestId,
            status: ProfileChangeRequestStatus.PENDING,
          },
          data: {
            status,
            reviewedById: reviewerId,
            reviewedAt: new Date(),
            reviewNote: reviewNote?.trim() || null,
          },
        });
        if (result.count !== 1) {
          throw new ConflictException('Request has already been reviewed');
        }

        if (status === ProfileChangeRequestStatus.APPROVED) {
          const changes = request.requestedChanges as Record<string, unknown>;
          const {
            name,
            phone,
            emergencyContact,
            address,
            licenseNumber,
            licenseExpiry,
          } = changes;
          const profile = await tx.driverProfile.findUniqueOrThrow({
            where: { id: driverId },
            select: { userId: true },
          });
          await tx.user.update({
            where: { id: profile.userId },
            data: {
              ...(typeof name === 'string' ? { name } : {}),
              ...(typeof phone === 'string' ? { phone } : {}),
            },
          });
          await tx.driverProfile.update({
            where: { id: driverId },
            data: {
              ...(typeof emergencyContact === 'string'
                ? { emergencyContact }
                : {}),
              ...(typeof address === 'string' ? { address } : {}),
              ...(typeof licenseNumber === 'string' ? { licenseNumber } : {}),
              ...(typeof licenseExpiry === 'string'
                ? { licenseExpiry: new Date(licenseExpiry) }
                : {}),
            },
          });
        }

        await tx.auditLog.create({
          data: {
            actorUserId: reviewerId,
            action:
              status === ProfileChangeRequestStatus.APPROVED
                ? 'DRIVER_PROFILE_CHANGE_APPROVED'
                : 'DRIVER_PROFILE_CHANGE_REJECTED',
            entityType: 'DriverProfileChangeRequest',
            entityId: requestId,
            metadata: {
              driverId,
              changedFields: Object.keys(
                request.requestedChanges as Record<string, unknown>,
              ),
              reviewNote: reviewNote?.trim() || null,
            },
          },
        });

        return tx.driverProfileChangeRequest.findUniqueOrThrow({
          where: { id: requestId },
          include: {
            reviewedBy: { select: { id: true, name: true } },
          },
        });
      });
    } catch (error) {
      this.handleDatabaseError(error);
    }
  }
}
