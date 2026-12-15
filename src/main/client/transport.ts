import WebSocket from 'ws';
import type { DataChangedEvent, UploadProgressEvent } from '../../shared/types';
import { normalizeHostUrl } from '../../shared/url';

export class ClientTransport {
  protected hostUrl = '';
  protected token: string | null = null;
  private ws: WebSocket | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private closed = false;

  constructor(
    private readonly onProgress: (event: UploadProgressEvent) => void,
    private readonly onDataChanged: (event: DataChangedEvent) => void,
  ) {}

  configure(hostUrl: string, token?: string): void {
    const clean = normalizeHostUrl(hostUrl);
    const changed = clean !== this.hostUrl;
    this.hostUrl = clean;
    if (token !== undefined) {
      this.token = token || null;
    }
    const wsClosed =
      !this.ws || this.ws.readyState === WebSocket.CLOSED || this.ws.readyState === WebSocket.CLOSING;
    if (changed || wsClosed) {
      this.reconnectWs();
    }
  }

  setToken(token: string | null): void {
    this.token = token;
    this.reconnectWs();
  }

  getToken(): string | null {
    return this.token;
  }

  getHostUrl(): string {
    return this.hostUrl;
  }

  close(): void {
    this.closed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }
  }

  private reconnectWs(): void {
    if (this.closed) return;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }

    if (!this.hostUrl || !this.token) return;

    try {
      const wsBase = this.hostUrl.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:');
      const wsUrl = `${wsBase}/api/ws?token=${encodeURIComponent(this.token)}`;
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.on('message', (raw) => {
        try {
          const msg = JSON.parse(raw.toString('utf-8')) as {
            type?: string;
            payload?: UploadProgressEvent;
            scope?: DataChangedEvent['scope'];
            timestamp?: string;
          };
          if (msg.type === 'upload:progress' && msg.payload) {
            this.onProgress(msg.payload);
          } else if (msg.type === 'data:changed' && msg.scope) {
            this.onDataChanged({
              type: 'data:changed',
              scope: msg.scope,
              timestamp: msg.timestamp ?? new Date().toISOString(),
            });
          }
        } catch {
          // Ignore malformed WS message
        }
      });

      ws.on('close', () => {
        if (this.ws === ws) {
          this.ws = null;
        }
        if (!this.closed && this.token && this.hostUrl) {
          this.reconnectTimer = setTimeout(() => {
            this.reconnectWs();
          }, 3000);
        }
      });

      ws.on('error', () => {
        // Handled by close reconnect
      });
    } catch {
      // Ignore WS init error
    }
  }

  protected ensureHostUrl(): string {
    if (!this.hostUrl) {
      throw new Error('URL Host belum diatur. Silakan isi alamat Host di Pengaturan.');
    }
    return this.hostUrl;
  }

  protected async requestJson<T>(
    endpoint: string,
    init?: RequestInit & { skipAuth?: boolean },
  ): Promise<T> {
    const base = this.ensureHostUrl();
    const headers = new Headers(init?.headers ?? {});
    if (!init?.skipAuth && this.token) {
      headers.set('Authorization', `Bearer ${this.token}`);
    }
    if (init?.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const res = await fetch(`${base}${endpoint}`, {
      ...init,
      headers,
    });

    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const body = (await res.json()) as { error?: string };
        if (body?.error) msg = body.error;
      } catch {
        // Ignore JSON parse failure
      }
      throw new Error(msg);
    }

    return (await res.json()) as T;
  }

  protected async uploadForm<T>(endpoint: string, form: FormData, fallbackError: string): Promise<T> {
    const base = this.ensureHostUrl();
    const headers = new Headers();
    if (this.token) {
      headers.set('Authorization', `Bearer ${this.token}`);
    }
    const res = await fetch(`${base}${endpoint}`, {
      method: 'POST',
      headers,
      body: form,
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(body.error ?? `${fallbackError} (HTTP ${res.status})`);
    }
    return (await res.json()) as T;
  }

  protected async fetchBinaryExport(
    endpoint: string,
    payload: unknown,
    errorPrefix: string,
  ): Promise<{ buffer: Buffer; count: number }> {
    const base = this.ensureHostUrl();
    const headers = new Headers({ 'Content-Type': 'application/json' });
    if (this.token) headers.set('Authorization', `Bearer ${this.token}`);
    const res = await fetch(`${base}${endpoint}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(`${errorPrefix} (HTTP ${res.status})`);
    }
    const count = Number(res.headers.get('X-Export-Count') ?? '0');
    const arrayBuf = await res.arrayBuffer();
    return { buffer: Buffer.from(arrayBuf), count };
  }
}
