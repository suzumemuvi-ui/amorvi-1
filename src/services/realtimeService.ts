import { io, Socket } from 'socket.io-client';
import { API_BASE_URL } from '../config/api';
import { playChatNotificationSound } from './chatNotificationSound';

export type RealtimeEvent = {
  id?: string;
  read?: boolean;
  createdAt?: string;
  type: 'message' | 'match' | 'connection' | string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
};

class RealtimeService {
  private socket: Socket | null = null;
  private token: string | null = null;
  private notificationListeners = new Set<(notification: RealtimeEvent) => void>();

  connect(token: string): void {
    if (this.socket && this.token === token) {
      return;
    }

    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }

    this.token = token;
    this.socket = io(API_BASE_URL, {
      transports: ['websocket'],
      forceNew: true,
      autoConnect: true,
      auth: { token: `Bearer ${token}` },
    });
    this.socket.on('notification', (notification: RealtimeEvent) => {
      if (notification.type === 'message' || notification.type === 'proximity') {
        void playChatNotificationSound();
      }
      this.notificationListeners.forEach(listener => listener(notification));
    });
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
    this.token = null;
  }

  onMessageReceived(callback: (payload: { message: Record<string, unknown> }) => void): void {
    this.socket?.on('message_received', callback);
  }

  onNotification(callback: (notification: RealtimeEvent) => void): () => void {
    this.notificationListeners.add(callback);
    return () => this.notificationListeners.delete(callback);
  }

  onMessageSent(callback: (payload: { message: Record<string, unknown> }) => void): void {
    this.socket?.on('message_sent', callback);
  }

  onMessageError(callback: (payload: { error: string }) => void): void {
    this.socket?.on('message_error', callback);
  }

  sendMessage(receiverId: string, content: string): void {
    this.socket?.emit('send_message', { receiverId, content });
  }

  joinRoom(roomId: string): void {
    this.socket?.emit('join_room', roomId);
  }

  leaveRoom(roomId: string): void {
    this.socket?.emit('leave_room', roomId);
  }
}

export const realtimeService = new RealtimeService();
