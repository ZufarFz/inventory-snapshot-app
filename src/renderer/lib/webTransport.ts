import type { DataChangedEvent, UploadProgressEvent } from '../../shared/types';

export interface WebTransport {
  getToken: () => string | null;
  setToken: (token: string | null) => void;
  requestJson: <T>(url: string, init?: RequestInit & { skipAuth?: boolean }) => Promise<T>;
  downloadBinary: (
    url: string,
    body: unknown,
    fallbackFileName: string,
  ) => Promise<{ savedPath: string; count: number }>;
  onDataChanged: (cb: (event: DataChangedEvent) => void) => () => void;
  onUploadProgress: (cb: (event: UploadProgressEvent) => void) => () => void;
}

export function createWebTransport(): WebTransport {
  let authToken: string | null = null;
  let ws: WebSocket | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let reconnectAttempts = 0;

  const progressListeners = new Set<(event: UploadProgressEvent) => void>();
  const dataChangedListeners = new Set<(event: DataChangedEvent) => void>();

  const closeSocket = () => {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (ws) {
      try {
        ws.close();
      } catch {
        // Ignore
      }
      ws = null;
    }
  };

  const connectSocket = () => {
    closeSocket();
    if (!authToken || typeof window === 'undefined') return;

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/api/ws?token=${encodeURIComponent(authToken)}`;

    try {
      const socket = new WebSocket(wsUrl);
      ws = socket;

      socket.onopen = () => {
        const wasReconnect = reconnectAttempts > 0;
        reconnectAttempts = 0;
        if (wasReconnect) {
          for (const listener of dataChangedListeners) {
            listener({
              type: 'data:changed',
              scope: 'snapshots',
              timestamp: new Date().toISOString(),
            });
          }
        }
      };

      socket.onmessage = (evt) => {
        try {
          const msg = JSON.parse(String(evt.data)) as {
            type?: string;
            payload?: UploadProgressEvent;
            scope?: DataChangedEvent['scope'];
            timestamp?: string;
          };
          if (msg.type === 'upload:progress' && msg.payload) {
            for (const listener of progressListeners) {
              listener(msg.payload);
            }
          } else if (msg.type === 'data:changed' && msg.scope) {
            const event: DataChangedEvent = {
              type: 'data:changed',
              scope: msg.scope,
              timestamp: msg.timestamp ?? new Date().toISOString(),
            };
            for (const listener of dataChangedListeners) {
              listener(event);
            }
          }
        } catch {
          // Ignore malformed WS message
        }
      };

      socket.onclose = () => {
        if (!authToken) return;
        reconnectAttempts += 1;
        const delayMs = Math.min(15000, 2000 * Math.pow(1.5, Math.min(reconnectAttempts, 5)));
        reconnectTimer = setTimeout(connectSocket, delayMs);
      };

      socket.onerror = () => {
        // Handled by onclose
      };
    } catch {
      // Ignore WS init failures
    }
  };

  const setToken = (token: string | null) => {
    authToken = token;
    if (token) {
      connectSocket();
    } else {
      closeSocket();
    }
  };

  async function requestJson<T>(
    url: string,
    init?: RequestInit & { skipAuth?: boolean },
  ): Promise<T> {
    const headers = new Headers(init?.headers ?? {});
    if (!init?.skipAuth && authToken) {
      headers.set('Authorization', `Bearer ${authToken}`);
    }
    if (init?.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const res = await fetch(url, {
      ...init,
      headers,
    });

    if (res.status === 401 && !init?.skipAuth) {
      setToken(null);
    }

    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const body = (await res.json()) as { error?: string };
        if (body?.error) msg = body.error;
      } catch {
        // Ignore
      }
      throw new Error(msg);
    }

    return (await res.json()) as T;
  }

  async function downloadBinary(url: string, body: unknown, fallbackFileName: string) {
    const headers = new Headers({ 'Content-Type': 'application/json' });
    if (authToken) {
      headers.set('Authorization', `Bearer ${authToken}`);
    }
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      let msg = `Gagal export data (HTTP ${res.status})`;
      try {
        const errBody = (await res.json()) as { error?: string };
        if (errBody?.error) msg = errBody.error;
      } catch {
        // Ignore
      }
      throw new Error(msg);
    }
    const count = Number(res.headers.get('X-Export-Count') ?? '0');
    const fileName = res.headers.get('X-Export-Filename') || fallbackFileName;
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    try {
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
    return { savedPath: `Download Browser (${fileName})`, count };
  }

  return {
    getToken: () => authToken,
    setToken,
    requestJson,
    downloadBinary,
    onDataChanged: (cb) => {
      dataChangedListeners.add(cb);
      return () => {
        dataChangedListeners.delete(cb);
      };
    },
    onUploadProgress: (cb) => {
      progressListeners.add(cb);
      return () => {
        progressListeners.delete(cb);
      };
    },
  };
}
