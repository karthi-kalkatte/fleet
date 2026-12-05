import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { JwtService } from '@nestjs/jwt';
import { Server, Socket } from 'socket.io';
import {
  UserRole,
  UserStatus,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

interface TrackingUser {
  id: string;
  role: UserRole;
}

@WebSocketGateway({
  namespace: '/tracking',
  cors: {
    origin: process.env.CORS_ORIGIN?.split(',') ?? true,
    credentials: true,
  },
})
export class TrackingGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server: Server;

  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async handleConnection(client: Socket) {
    try {
      const authToken = client.handshake.auth?.token;
      const header = client.handshake.headers.authorization;

      const token =
        typeof authToken === 'string'
          ? authToken.replace(/^Bearer\s+/i, '')
          : typeof header === 'string'
            ? header.replace(/^Bearer\s+/i, '')
            : '';

      if (!token) {
        client.disconnect(true);
        return;
      }

      const payload = await this.jwtService.verifyAsync<{
        sub: string;
      }>(token);

      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, role: true, status: true },
      });

      if (!user || user.status !== UserStatus.ACTIVE) {
        client.disconnect(true);
        return;
      }

      client.data.user = {
        id: user.id,
        role: user.role,
      } satisfies TrackingUser;

      await client.join(`user:${user.id}`);
    } catch {
      client.disconnect(true);
    }
  }

  handleDisconnect(_client: Socket) {
    // Socket.IO automatically removes disconnected clients from rooms.
  }

  @SubscribeMessage('trip.join')
  async joinTrip(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { tripId?: string },
  ) {
    const user = client.data.user as TrackingUser | undefined;
    const tripId = payload?.tripId;

    if (
      !user ||
      typeof tripId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        tripId,
      )
    ) {
      return { success: false, message: 'Invalid trip subscription' };
    }

    const trip = await this.prisma.trip.findUnique({
      where: { id: tripId },
      select: {
        id: true,
        driver: { select: { userId: true } },
      },
    });

    if (!trip) {
      return { success: false, message: 'Trip not found' };
    }

    const isManager =
      user.role === UserRole.SUPER_ADMIN ||
      user.role === UserRole.MANAGER;

    if (!isManager && trip.driver.userId !== user.id) {
      return { success: false, message: 'Access denied' };
    }

    await client.join(`trip:${tripId}`);

    return {
      success: true,
      event: 'trip.joined',
      tripId,
    };
  }

  broadcastLocation(tripId: string, location: {
    id: bigint;
    clientEventId: string;
    latitude: unknown;
    longitude: unknown;
    accuracyMeters: number | null;
    speedKph: number | null;
    heading: number | null;
    recordedAt: Date;
  }) {
    this.server
      .to(`trip:${tripId}`)
      .emit('tracking.location', {
        tripId,
        id: location.id.toString(),
        clientEventId: location.clientEventId,
        latitude: Number(location.latitude),
        longitude: Number(location.longitude),
        accuracyMeters: location.accuracyMeters,
        speedKph: location.speedKph,
        heading: location.heading,
        recordedAt: location.recordedAt.toISOString(),
      });
  }
}
