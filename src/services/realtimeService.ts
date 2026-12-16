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

export type ChatMessage = {
  id: string;
  senderId: string;
  receiverId: string;
  content: string;
  read: boolean;
  createdAt: string;
};

class RealtimeService {
  private socket: Socket | null = null;
  private token: string | null = null;
  private notificationListeners = new Set<(notification: RealtimeEvent) => void>();
  private messageReceivedListeners = new Set<(payload: {message: ChatMessage}) => void>();
  private messageSentListeners = new Set<(payload: {message: ChatMessage}) => void>();
  private messageErrorListeners = new Set<(payload: {error: string}) => void>();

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
    this.socket.on('message_received', (payload: {message: ChatMessage}) => {
      this.messageReceivedListeners.forEach(listener => listener(payload));
    });
    this.socket.on('message_sent', (payload: {message: ChatMessage}) => {
      this.messageSentListeners.forEach(listener => listener(payload));
    });
    this.socket.on('message_error', (payload: {error: string}) => {
      this.messageErrorListeners.forEach(listener => listener(payload));
    });
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
    this.token = null;
  }

  isConnected(): boolean {
    return Boolean(this.socket?.connected);
  }

  onMessageReceived(callback: (payload: { message: ChatMessage }) => void): () => void {
    this.messageReceivedListeners.add(callback);
    return () => this.messageReceivedListeners.delete(callback);
  }

  onNotification(callback: (notification: RealtimeEvent) => void): () => void {
    this.notificationListeners.add(callback);
    return () => this.notificationListeners.delete(callback);
  }

  onMessageSent(callback: (payload: { message: ChatMessage }) => void): () => void {
    this.messageSentListeners.add(callback);
    return () => this.messageSentListeners.delete(callback);
  }

  onMessageError(callback: (payload: { error: string }) => void): () => void {
    this.messageErrorListeners.add(callback);
    return () => this.messageErrorListeners.delete(callback);
  }

  sendMessage(receiverId: string, content: string): Promise<ChatMessage> {
    const socket = this.socket;
    if (!socket?.connected) return Promise.reject(new Error('Realtime connection is unavailable'));
    return new Promise((resolve, reject) => {
      socket.timeout(10_000).emit(
        'send_message',
        { receiverId, content },
        (timeoutError: Error | null, response?: { message?: ChatMessage; error?: string }) => {
          if (timeoutError) {
            reject(new Error('The chat server did not respond. Check your connection and try again.'));
          } else if (response?.error) {
            reject(new Error(response.error));
          } else if (response?.message) {
            resolve(response.message);
          } else {
            reject(new Error('The chat server returned an invalid response.'));
          }
        },
      );
    });
  }
}

export const realtimeService = new RealtimeService();
