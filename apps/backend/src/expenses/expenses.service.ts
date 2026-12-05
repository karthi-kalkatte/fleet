import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ExpenseStatus,
  NotificationType,
  UserRole,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateExpenseDto } from './dto/create-expense.dto.js';
import { CreateReceiptUploadDto } from './dto/create-receipt-upload.dto.js';
import { S3StorageService } from '../storage/s3-storage.service.js';

interface AuthUser {
  id: string;
  role: UserRole;
}

@Injectable()
export class ExpensesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: S3StorageService,
  ) {}

  async createReceiptUploadUrl(dto: CreateReceiptUploadDto, user: AuthUser) {
    const trip = await this.prisma.trip.findUnique({
      where: { id: dto.tripId },
      select: { driver: { select: { userId: true } } },
    });

    if (!trip) throw new NotFoundException('Trip not found');
    if (trip.driver.userId !== user.id) {
      throw new ForbiddenException('You can only upload receipts for your own trips');
    }

    return this.storage.createReceiptUploadUrl(
      user.id, dto.tripId, dto.contentType, dto.sizeBytes,
    );
  }

  async getReceiptDownloadUrl(id: string, user: AuthUser) {
    const expense = await this.findOne(id, user);
    if (!expense.receiptUrl) {
      throw new NotFoundException('This expense has no receipt');
    }
    return {
      downloadUrl: await this.storage.createReceiptDownloadUrl(expense.receiptUrl),
      expiresIn: 300,
    };
  }

  private canReview(user: AuthUser): boolean {
    const reviewerRoles: UserRole[] = [
      UserRole.SUPER_ADMIN,
      UserRole.MANAGER,
      UserRole.ACCOUNTANT,
    ];

    return reviewerRoles.includes(user.role);
  }

  private assertReviewer(user: AuthUser): void {
    if (!this.canReview(user)) {
      throw new ForbiddenException(
        'Only managers, super admins and accountants can review expenses',
      );
    }
  }

  async create(dto: CreateExpenseDto, user: AuthUser) {
    if (user.role !== UserRole.DRIVER) {
      throw new ForbiddenException(
        'Only drivers can submit expenses',
      );
    }

    const trip = await this.prisma.trip.findUnique({
      where: { id: dto.tripId },
      include: {
        driver: {
          select: {
            userId: true,
            user: { select: { name: true } },
          },
        },
      },
    });

    if (!trip) {
      throw new NotFoundException('Trip not found');
    }

    if (trip.driver.userId !== user.id) {
      throw new ForbiddenException(
        'You can only submit expenses for your own trips',
      );
    }

    if (dto.receiptKey) {
      await this.storage.assertReceiptObject(dto.receiptKey, user.id, dto.tripId);
    }

    return this.prisma.$transaction(async (tx) => {
      const expense = await tx.expense.create({
        data: {
          tripId: dto.tripId,
          submittedById: user.id,
          category: dto.category,
          amount: dto.amount,
          currency: dto.currency ?? 'INR',
          description: dto.description,
          receiptUrl: dto.receiptKey,
        },
        include: {
          trip: {
            select: { id: true, tripNumber: true },
          },
          submittedBy: {
            select: { id: true, name: true },
          },
        },
      });

      const reviewers = await tx.user.findMany({
        where: {
          role: {
            in: [UserRole.SUPER_ADMIN, UserRole.MANAGER, UserRole.ACCOUNTANT],
          },
          status: 'ACTIVE',
        },
        select: { id: true },
      });

      if (reviewers.length > 0) {
        await tx.notification.createMany({
          data: reviewers.map((reviewer) => ({
            userId: reviewer.id,
            title: 'New expense submitted',
            body: `${trip.driver.user.name} submitted an expense of ${expense.currency} ${expense.amount.toString()} for trip ${trip.tripNumber}`,
            type: NotificationType.EXPENSE_SUBMITTED,
            data: {
              expenseId: expense.id,
              tripId: trip.id,
              tripNumber: trip.tripNumber,
            },
          })),
        });
      }

      return expense;
    });
  }

  async findAll(user: AuthUser) {
    const where = this.canReview(user)
      ? {}
      : { submittedById: user.id };

    return this.prisma.expense.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        trip: {
          select: {
            id: true,
            tripNumber: true,
            startLocation: true,
            endLocation: true,
          },
        },
        submittedBy: {
          select: { id: true, name: true },
        },
        approvedBy: {
          select: { id: true, name: true },
        },
      },
    });
  }

  async findOne(id: string, user: AuthUser) {
    const expense = await this.prisma.expense.findUnique({
      where: { id },
      include: {
        trip: {
          select: {
            id: true,
            tripNumber: true,
            startLocation: true,
            endLocation: true,
          },
        },
        submittedBy: {
          select: { id: true, name: true },
        },
        approvedBy: {
          select: { id: true, name: true },
        },
      },
    });

    if (!expense) {
      throw new NotFoundException('Expense not found');
    }

    if (!this.canReview(user) && expense.submittedById !== user.id) {
      throw new ForbiddenException('You cannot access this expense');
    }

    return expense;
  }

  async approve(id: string, user: AuthUser) {
    this.assertReviewer(user);

    return this.prisma.$transaction(async (tx) => {
      const result = await tx.expense.updateMany({
        where: {
          id,
          status: ExpenseStatus.PENDING,
        },
        data: {
          status: ExpenseStatus.APPROVED,
          approvedById: user.id,
          approvedAt: new Date(),
          rejectionReason: null,
        },
      });

      if (result.count !== 1) {
        const existing = await tx.expense.findUnique({
          where: { id },
          select: { id: true },
        });

        if (!existing) {
          throw new NotFoundException('Expense not found');
        }

        throw new ConflictException(
          'Only pending expenses can be approved',
        );
      }

      const expense = await tx.expense.findUniqueOrThrow({
        where: { id },
        include: {
          trip: { select: { id: true, tripNumber: true } },
          submittedBy: { select: { id: true, name: true } },
          approvedBy: { select: { id: true, name: true } },
        },
      });

      await tx.notification.create({
        data: {
          userId: expense.submittedById,
          title: 'Expense approved',
          body: `Your expense of ${expense.currency} ${expense.amount.toString()} for trip ${expense.trip.tripNumber} was approved`,
          type: NotificationType.EXPENSE_APPROVED,
          data: { expenseId: expense.id, tripId: expense.tripId },
        },
      });

      return expense;
    });
  }

  async reject(id: string, reason: string, user: AuthUser) {
    this.assertReviewer(user);

    return this.prisma.$transaction(async (tx) => {
      const result = await tx.expense.updateMany({
        where: {
          id,
          status: ExpenseStatus.PENDING,
        },
        data: {
          status: ExpenseStatus.REJECTED,
          rejectionReason: reason,
        },
      });

      if (result.count !== 1) {
        const existing = await tx.expense.findUnique({
          where: { id },
          select: { id: true },
        });

        if (!existing) {
          throw new NotFoundException('Expense not found');
        }

        throw new ConflictException(
          'Only pending expenses can be rejected',
        );
      }

      const expense = await tx.expense.findUniqueOrThrow({
        where: { id },
        include: {
          trip: { select: { id: true, tripNumber: true } },
          submittedBy: { select: { id: true, name: true } },
          approvedBy: { select: { id: true, name: true } },
        },
      });

      await tx.notification.create({
        data: {
          userId: expense.submittedById,
          title: 'Expense rejected',
          body: `Your expense of ${expense.currency} ${expense.amount.toString()} for trip ${expense.trip.tripNumber} was rejected: ${reason}`,
          type: NotificationType.EXPENSE_REJECTED,
          data: { expenseId: expense.id, tripId: expense.tripId },
        },
      });

      return expense;
    });
  }
}
