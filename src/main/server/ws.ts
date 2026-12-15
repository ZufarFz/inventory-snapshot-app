import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocket, WebSocketServer } from 'ws';
import type { DataChangedScope, UploadProgressEvent } from '../../shared/types';
import type { SnapshotDatabase } from '../database';

export class LanWebSocketHub {
  private wss: WebSocketServer;
  private clients = new Set<WebSocket>();
  private heartbeatTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly db: SnapshotDatabase,
    private readonly onClientsChanged?: (count: number) => void,
  ) {
    this.wss = new WebSocketServer({ noServer: true });
    this.wss.on('connection', (ws: WebSocket) => {
      this.clients.add(ws);
      (ws as WebSocket & { isAlive?: boolean }).isAlive = true;
      this.notifyClientsChanged();

      ws.on('pong', () => {
        (ws as WebSocket & { isAlive?: boolean }).isAlive = true;
      });

      ws.on('close', () => {
        if (this.clients.delete(ws)) {
          this.notifyClientsChanged();
        }
      });

      ws.on('error', () => {
        if (this.clients.delete(ws)) {
          this.notifyClientsChanged();
        }
      });

      ws.send(
        JSON.stringify({
          type: 'connected',
          connectedClients: this.clients.size,
        }),
      );
    });

    this.heartbeatTimer = setInterval(() => {
      let removed = false;
      for (const ws of this.clients) {
        const sock = ws as WebSocket & { isAlive?: boolean };
        if (sock.isAlive === false) {
          this.clients.delete(ws);
          ws.terminate();
          removed = true;
          continue;
        }
        sock.isAlive = false;
        ws.ping();
      }
      if (removed) {
        this.notifyClientsChanged();
      }
    }, 30_000);
  }

  private notifyClientsChanged(): void {
    this.onClientsChanged?.(this.clients.size);
  }

  handleUpgrade(request: IncomingMessage, socket: Duplex, head: Buffer): void {
    try {
      const url = new URL(request.url || '/', 'http://localhost');
      if (url.pathname !== '/api/ws') {
        socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
        socket.destroy();
        return;
      }

      const token = url.searchParams.get('token')?.trim() ?? '';
      const session = this.db.getSessionByToken(token);
      if (!session) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }

      this.wss.handleUpgrade(request, socket, head, (ws) => {
        this.wss.emit('connection', ws, request);
      });
    } catch {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      socket.destroy();
    }
  }

  getConnectedCount(): number {
    return this.clients.size;
  }

  broadcastProgress(event: UploadProgressEvent): void {
    const payload = JSON.stringify({
      type: 'upload:progress',
      payload: event,
    });
    this.broadcastRaw(payload);
  }

  broadcastDataChanged(scope: DataChangedScope): void {
    const payload = JSON.stringify({
      type: 'data:changed',
      scope,
      timestamp: new Date().toISOString(),
    });
    this.broadcastRaw(payload);
  }

  private broadcastRaw(payload: string): void {
    for (const ws of this.clients) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(payload);
      }
    }
  }

  close(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    for (const ws of this.clients) {
      try {
        ws.close();
      } catch {
        ws.terminate();
      }
    }
    this.clients.clear();
    this.wss.close();
  }
}
