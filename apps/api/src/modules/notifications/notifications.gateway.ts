import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { PrismaService } from '../../prisma/prisma.service';

@WebSocketGateway({
  namespace: '/ws',
  cors: {
    origin: process.env.WEB_URL || 'http://localhost:3000',
    credentials: true,
  },
})
export class NotificationsGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(NotificationsGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async handleConnection(client: Socket) {
    try {
      const token = client.handshake.auth?.token as string | undefined;
      if (!token) {
        client.disconnect();
        return;
      }

      const secret = process.env.JWT_ACCESS_SECRET || 'dev-access-secret';
      const payload = await this.jwtService.verifyAsync<{
        sub: number;
        tv?: number;
      }>(token, { secret });

      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, isLocked: true, tokenVersion: true },
      });

      if (
        !user ||
        user.isLocked ||
        (payload.tv !== undefined && payload.tv !== user.tokenVersion)
      ) {
        client.disconnect();
        return;
      }

      client.data.userId = user.id;
      await client.join(`user:${user.id}`);
    } catch (err) {
      this.logger.warn(`WS connection rejected: ${(err as Error)?.message}`);
      client.disconnect();
    }
  }

  handleDisconnect(client: Socket) {
    if (client.data?.userId) {
      client.leave(`user:${client.data.userId}`);
    }
  }

  @SubscribeMessage('conv:join')
  async handleJoinConv(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { conversationId: number },
  ) {
    const userId = client.data?.userId as number | undefined;
    if (!userId || !data?.conversationId) return;
    const conv = await this.prisma.conversation.findUnique({
      where: { id: Number(data.conversationId) },
      select: { buyerId: true, sellerId: true },
    });
    if (!conv || (conv.buyerId !== userId && conv.sellerId !== userId)) return;
    await client.join(`conv:${data.conversationId}`);
  }

  @SubscribeMessage('conv:leave')
  async handleLeaveConv(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { conversationId: number },
  ) {
    if (!data?.conversationId) return;
    await client.leave(`conv:${data.conversationId}`);
  }

  emitToUser(userId: number, event: string, payload: unknown) {
    this.server?.to(`user:${userId}`).emit(event, payload);
  }

  emitToConv(convId: number, event: string, payload: unknown) {
    this.server?.to(`conv:${convId}`).emit(event, payload);
  }
}
