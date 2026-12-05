import {
  Injectable,
  UnauthorizedException,
  HttpException,
  HttpStatus,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHmac, createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';

const OTP_EXPIRY_MS = 5 * 60 * 1000;
const OTP_WINDOW_MS = 15 * 60 * 1000;
const MAX_OTP_REQUESTS = 3;
const MAX_OTP_ATTEMPTS = 5;
const ACCESS_TOKEN_SECONDS = 15 * 60;
const REFRESH_TOKEN_DAYS = 30;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  private otpHash(phone: string, otp: string): string {
    return createHmac(
      'sha256',
      this.config.getOrThrow<string>('OTP_HMAC_SECRET'),
    )
      .update(`${phone}:${otp}`)
      .digest('hex');
  }

  private tokenHash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  async requestOtp(phone: string) {
    if (this.config.get('NODE_ENV') === 'production') {
      throw new ServiceUnavailableException(
        'SMS delivery has not been configured',
      );
    }

    const since = new Date(Date.now() - OTP_WINDOW_MS);

    const requests = await this.prisma.otpVerification.count({
      where: {
        phone,
        createdAt: { gte: since },
      },
    });

    if (requests >= MAX_OTP_REQUESTS) {
      throw new HttpException(
        'Too many OTP requests. Try again later.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { phone },
      select: { id: true, status: true },
    });

    // Do not disclose whether a phone number has an account.
    if (!user || user.status !== 'ACTIVE') {
      return {
        message: 'If the account is eligible, an OTP will be sent.',
      };
    }

    const now = new Date();
    const otp = randomInt(100000, 1000000).toString();

    await this.prisma.otpVerification.updateMany({
      where: {
        phone,
        consumedAt: null,
      },
      data: { consumedAt: now },
    });

    await this.prisma.otpVerification.create({
      data: {
        phone,
        codeHash: this.otpHash(phone, otp),
        expiresAt: new Date(now.getTime() + OTP_EXPIRY_MS),
      },
    });

    // Development-only delivery. Never return the OTP in the HTTP response.
    console.info(`[FLEETTRACK DEV OTP] ${phone}: ${otp}`);

    return {
      message: 'If the account is eligible, an OTP will be sent.',
    };
  }

  async verifyOtp(phone: string, otp: string) {
    const now = new Date();

    const record = await this.prisma.otpVerification.findFirst({
      where: {
        phone,
        consumedAt: null,
        expiresAt: { gt: now },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!record || record.attempts >= MAX_OTP_ATTEMPTS) {
      throw new UnauthorizedException('Invalid or expired OTP');
    }

    await this.prisma.otpVerification.update({
      where: { id: record.id },
      data: { attempts: { increment: 1 } },
    });

    const expected = Buffer.from(record.codeHash, 'hex');
    const supplied = Buffer.from(this.otpHash(phone, otp), 'hex');

    if (
      expected.length !== supplied.length ||
      !timingSafeEqual(expected, supplied)
    ) {
      throw new UnauthorizedException('Invalid or expired OTP');
    }

    const consumed = await this.prisma.otpVerification.updateMany({
      where: {
        id: record.id,
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
      data: { consumedAt: new Date() },
    });

    if (consumed.count !== 1) {
      throw new UnauthorizedException('Invalid or expired OTP');
    }

    const user = await this.prisma.user.findUnique({
      where: { phone },
      select: {
        id: true,
        name: true,
        phone: true,
        role: true,
        status: true,
      },
    });

    if (!user || user.status !== 'ACTIVE') {
      throw new UnauthorizedException('Account is not active');
    }

    return this.issueTokens(user);
  }

  private async issueTokens(user: {
    id: string;
    name: string;
    phone: string;
    role: string;
  }) {
    const accessToken = await this.jwt.signAsync({
      sub: user.id,
      role: user.role,
    });

    const refreshToken = randomBytes(48).toString('base64url');

    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: this.tokenHash(refreshToken),
        expiresAt: new Date(
          Date.now() + REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000,
        ),
      },
    });

    return {
      accessToken,
      refreshToken,
      tokenType: 'Bearer',
      expiresIn: ACCESS_TOKEN_SECONDS,
      user,
    };
  }

  async refresh(refreshToken: string) {
    const tokenHash = this.tokenHash(refreshToken);
    const record = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (
      !record ||
      record.revokedAt ||
      record.expiresAt <= new Date() ||
      record.user.status !== 'ACTIVE'
    ) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const nextToken = randomBytes(48).toString('base64url');

    const rotated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.refreshToken.updateMany({
        where: {
          id: record.id,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        data: { revokedAt: new Date() },
      });

      if (result.count !== 1) {
        throw new UnauthorizedException('Refresh token already used');
      }

      await tx.refreshToken.create({
        data: {
          userId: record.userId,
          tokenHash: this.tokenHash(nextToken),
          expiresAt: new Date(
            Date.now() + REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000,
          ),
        },
      });

      return true;
    });

    if (!rotated) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const accessToken = await this.jwt.signAsync({
      sub: record.user.id,
      role: record.user.role,
    });

    return {
      accessToken,
      refreshToken: nextToken,
      tokenType: 'Bearer',
      expiresIn: ACCESS_TOKEN_SECONDS,
    };
  }

  async logout(refreshToken: string) {
    await this.prisma.refreshToken.updateMany({
      where: {
        tokenHash: this.tokenHash(refreshToken),
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });

    return { message: 'Logged out successfully' };
  }
}
