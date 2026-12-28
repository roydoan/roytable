import { Logger } from '@nestjs/common';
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
import type { PresenceCursorPayload } from '@nc/shared';

@WebSocketGateway({
  path: '/rt',
  cors: {
    origin: '*',
    credentials: true,
  },
})
export class RealtimeGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(RealtimeGateway.name);

  @WebSocketServer()
  server: Server;

  // socketId -> PresenceCursorPayload
  private readonly activePresence = new Map<string, PresenceCursorPayload>();

  handleConnection(client: Socket) {
    this.logger.debug(`Realtime client connected: ${client.id}`);
  }

  handleDisconnect(client: Socket) {
    const prev = this.activePresence.get(client.id);
    if (prev) {
      this.activePresence.delete(client.id);
      this.server?.to(`base:${prev.baseId}`).emit('presence:leave', {
        socketId: client.id,
        userId: prev.userId,
      });
    }
  }

  @SubscribeMessage('presence:join')
  handleJoin(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: PresenceCursorPayload,
  ) {
    if (!payload?.baseId) return;
    client.join(`base:${payload.baseId}`);
    if (payload.viewId) client.join(`view:${payload.viewId}`);
    if (payload.userId) client.join(`user:${payload.userId}`);

    this.activePresence.set(client.id, payload);

    // Broadcast to peers in base
    client.to(`base:${payload.baseId}`).emit('presence:join', {
      socketId: client.id,
      ...payload,
    });

    // Return current peers in this base
    const peers = Array.from(this.activePresence.entries())
      .filter(([sid, p]) => sid !== client.id && p.baseId === payload.baseId)
      .map(([socketId, p]) => ({ socketId, ...p }));
    return { ok: true, peers };
  }

  @SubscribeMessage('presence:leave')
  handleLeave(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { baseId?: string; viewId?: string },
  ) {
    const prev = this.activePresence.get(client.id);
    if (payload?.baseId) client.leave(`base:${payload.baseId}`);
    if (payload?.viewId) client.leave(`view:${payload.viewId}`);
    if (prev) {
      this.activePresence.delete(client.id);
      this.server?.to(`base:${prev.baseId}`).emit('presence:leave', {
        socketId: client.id,
        userId: prev.userId,
      });
    }
    return { ok: true };
  }

  @SubscribeMessage('presence:cursor')
  handleCursor(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: PresenceCursorPayload,
  ) {
    if (!payload?.baseId) return;
    this.activePresence.set(client.id, payload);
    client.to(`base:${payload.baseId}`).emit('presence:cursor', {
      socketId: client.id,
      ...payload,
    });
  }

  emitRecordEvent(
    baseId: string,
    event: 'record:created' | 'record:updated' | 'record:deleted',
    payload: Record<string, any>,
  ) {
    this.server?.to(`base:${baseId}`).emit(event, payload);
  }

  emitSchemaEvent(baseId: string, payload: Record<string, any>) {
    this.server?.to(`base:${baseId}`).emit('schema:updated', payload);
  }

  emitCommentEvent(
    baseId: string,
    event: 'comment:created' | 'comment:resolved' | 'comment:updated',
    payload: Record<string, any>,
  ) {
    this.server?.to(`base:${baseId}`).emit(event, payload);
  }

  emitNotification(userId: string, payload: Record<string, any>) {
    this.server?.to(`user:${userId}`).emit('notification:new', payload);
  }
}
