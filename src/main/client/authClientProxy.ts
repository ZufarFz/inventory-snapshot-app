import type {
  AuditTrailQueryResult,
  AuthLoginResponse,
  AuthSessionStatus,
  UserRecord,
  UserRole,
} from '../../shared/types';
import { ClientTransport } from './transport';

export class AuthClientProxy extends ClientTransport {
  async ping(
    customUrl?: string,
  ): Promise<{ name: string; version: string; mode: string; lanEnabled: boolean }> {
    const target = (customUrl ?? this.ensureHostUrl()).trim().replace(/\/+$/, '');
    const res = await fetch(`${target}/api/ping`, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) {
      throw new Error(`Host tidak merespons (HTTP ${res.status})`);
    }
    return (await res.json()) as {
      name: string;
      version: string;
      mode: string;
      lanEnabled: boolean;
    };
  }

  async getAuthStatus(): Promise<AuthSessionStatus> {
    if (!this.hostUrl) {
      return { hasUsers: true, authenticated: false, user: null, hostUnreachable: true };
    }
    try {
      return await this.requestJson<AuthSessionStatus>('/api/auth/status', {
        signal: AbortSignal.timeout(4000),
      });
    } catch {
      return { hasUsers: true, authenticated: false, user: null, hostUnreachable: true };
    }
  }

  async setupAdmin(username: string, password: string): Promise<AuthLoginResponse> {
    const res = await this.requestJson<AuthLoginResponse>('/api/auth/setup-admin', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
      skipAuth: true,
    });
    this.setToken(res.token);
    return res;
  }

  async login(username: string, password: string): Promise<AuthLoginResponse> {
    const res = await this.requestJson<AuthLoginResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
      skipAuth: true,
    });
    this.setToken(res.token);
    return res;
  }

  async logout(): Promise<void> {
    if (this.token && this.hostUrl) {
      try {
        await this.requestJson('/api/auth/logout', { method: 'POST' });
      } catch {
        // Ignore network error on logout
      }
    }
    this.setToken(null);
  }

  listUsers(): Promise<UserRecord[]> {
    return this.requestJson<UserRecord[]>('/api/users');
  }

  createUser(username: string, password: string, role: UserRole): Promise<UserRecord> {
    return this.requestJson<UserRecord>('/api/users', {
      method: 'POST',
      body: JSON.stringify({ username, password, role }),
    });
  }

  resetUserPassword(userId: number, newPassword: string): Promise<{ ok: boolean }> {
    return this.requestJson<{ ok: boolean }>(`/api/users/${userId}/password`, {
      method: 'POST',
      body: JSON.stringify({ newPassword }),
    });
  }

  deleteUser(userId: number): Promise<{ ok: boolean }> {
    return this.requestJson<{ ok: boolean }>(`/api/users/${userId}`, { method: 'DELETE' });
  }

  queryAuditTrail(
    search?: string,
    action?: string,
    page = 1,
    pageSize = 50,
  ): Promise<AuditTrailQueryResult> {
    const qs = new URLSearchParams({
      search: search ?? '',
      action: action ?? '',
      page: String(page),
      pageSize: String(pageSize),
    });
    return this.requestJson<AuditTrailQueryResult>(`/api/audit?${qs.toString()}`);
  }
}
