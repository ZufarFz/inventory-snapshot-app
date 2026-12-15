import { app, ipcMain, shell } from 'electron';
import type { AppMode, AppSettings, ServerLanStatus, UserRole } from '../../shared/types';
import { normalizeHostUrl } from '../../shared/url';
import type { MainAppContext } from '../appContext';
import { scanLanHosts } from '../server/discovery';
import { getHostFirewallStatus, repairHostFirewall } from '../server/firewall';
import {
  createUserAccount,
  deleteUserAccount,
  getAuthSessionStatus,
  listUsers,
  loginWithCredentials,
  logoutByToken,
  queryAuditTrail,
  resetUserPassword,
  setupInitialAdminAndLogin,
} from '../services/authService';
import { saveSettings } from '../settings';

export function registerAuthAndModeIpc(ctx: MainAppContext): void {
  ipcMain.handle('app:runtimeContext', () => ctx.getRuntimeContext());

  ipcMain.handle('app:setMode', async (_evt, mode: Exclude<AppMode, null>, hostUrl?: string) => {
    if (ctx.currentSettings.server.mode !== null && ctx.currentSettings.server.mode !== mode) {
      throw new Error('Mode aplikasi sudah dikunci saat instalasi dan tidak dapat diubah.');
    }

    const nextSettings: AppSettings = {
      ...ctx.currentSettings,
      server: {
        ...ctx.currentSettings.server,
        mode,
        hostUrl:
          hostUrl !== undefined ? normalizeHostUrl(hostUrl) : ctx.currentSettings.server.hostUrl,
      },
    };
    ctx.currentSettings = saveSettings(ctx.appPaths.settingsPath, nextSettings);

    if (mode === 'client') {
      if (ctx.lanServer) {
        await ctx.lanServer.stop();
        ctx.lanServer = null;
      }
      if (ctx.db) {
        ctx.db.close();
        ctx.db = null;
      }
      ctx.ensureRemoteClient();
    } else {
      if (ctx.remoteClient) {
        ctx.remoteClient.close();
        ctx.remoteClient = null;
      }
      ctx.ensureHostDb();
      await ctx.syncLanServerState();
    }

    return ctx.getRuntimeContext();
  });

  ipcMain.handle('server:status', () => {
    if (ctx.lanServer) return ctx.lanServer.getStatus();
    return {
      running: false,
      lanEnabled: ctx.currentSettings.server.lanEnabled,
      port: ctx.currentSettings.server.port,
      bindAddress: ctx.currentSettings.server.bindAddress,
      urls: [],
      ips: [],
      connectedClients: 0,
    } satisfies ServerLanStatus;
  });

  ipcMain.handle('server:toggleLan', async (_evt, enabled: boolean) => {
    if (ctx.isClientMode()) {
      throw new Error('Toggle Akses LAN hanya tersedia pada mode Host.');
    }
    ctx.requireHostAdmin();
    ctx.currentSettings = saveSettings(ctx.appPaths.settingsPath, {
      ...ctx.currentSettings,
      server: {
        ...ctx.currentSettings.server,
        mode: ctx.currentSettings.server.mode ?? 'host',
        lanEnabled: Boolean(enabled),
      },
    });
    return ctx.syncLanServerState();
  });

  ipcMain.handle('server:scanHosts', () => scanLanHosts());

  ipcMain.handle('server:firewallStatus', () => {
    if (ctx.isClientMode()) {
      return { supported: false, blocked: false, allowed: true, exePath: '' };
    }
    return getHostFirewallStatus(app.getPath('exe'));
  });

  ipcMain.handle('server:repairFirewall', () => {
    if (ctx.isClientMode()) {
      throw new Error('Pengaturan firewall hanya tersedia pada mode Host.');
    }
    ctx.requireHostAdmin();
    return repairHostFirewall(app.getPath('exe'), ctx.currentSettings.server.port);
  });

  ipcMain.handle('server:pingHost', async (_evt, url: string) => {
    const clean = normalizeHostUrl(url);
    const res = await fetch(`${clean}/api/ping`, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) {
      throw new Error(`Host tidak merespons (HTTP ${res.status})`);
    }
    return res.json();
  });

  ipcMain.handle('app:openExternal', async (_evt, url: string) => {
    if (/^https?:\/\//i.test(url)) {
      await shell.openExternal(url);
    }
  });

  ipcMain.handle('auth:status', () => {
    if (ctx.isClientMode()) {
      return ctx.ensureRemoteClient().getAuthStatus();
    }
    return getAuthSessionStatus(ctx.ensureHostDb(), ctx.currentSettings.server.authToken);
  });

  ipcMain.handle('auth:setupAdmin', async (_evt, username: string, password: string) => {
    const res = ctx.isClientMode()
      ? await ctx.ensureRemoteClient().setupAdmin(username, password)
      : setupInitialAdminAndLogin(ctx.ensureHostDb(), username, password, '127.0.0.1');

    ctx.currentSettings = saveSettings(ctx.appPaths.settingsPath, {
      ...ctx.currentSettings,
      server: { ...ctx.currentSettings.server, authToken: res.token },
    });
    return res;
  });

  ipcMain.handle('auth:login', async (_evt, username: string, password: string) => {
    const res = ctx.isClientMode()
      ? await ctx.ensureRemoteClient().login(username, password)
      : loginWithCredentials(ctx.ensureHostDb(), username, password, '127.0.0.1');

    ctx.currentSettings = saveSettings(ctx.appPaths.settingsPath, {
      ...ctx.currentSettings,
      server: { ...ctx.currentSettings.server, authToken: res.token },
    });
    return res;
  });

  ipcMain.handle('auth:logout', async () => {
    if (ctx.isClientMode()) {
      await ctx.ensureRemoteClient().logout();
    } else if (ctx.currentSettings.server.authToken) {
      logoutByToken(ctx.ensureHostDb(), ctx.currentSettings.server.authToken, '127.0.0.1');
    }
    ctx.currentSettings = saveSettings(ctx.appPaths.settingsPath, {
      ...ctx.currentSettings,
      server: { ...ctx.currentSettings.server, authToken: undefined },
    });
  });

  ipcMain.handle('users:list', () => {
    if (ctx.isClientMode()) return ctx.ensureRemoteClient().listUsers();
    ctx.requireHostAdmin();
    return listUsers(ctx.ensureHostDb());
  });

  ipcMain.handle('users:create', (_evt, username: string, password: string, role: UserRole) => {
    if (ctx.isClientMode()) return ctx.ensureRemoteClient().createUser(username, password, role);
    const actor = ctx.requireHostAdmin();
    return createUserAccount(ctx.ensureHostDb(), username, password, role, {
      userId: actor.id,
      username: actor.username,
      clientIp: '127.0.0.1',
    });
  });

  ipcMain.handle('users:resetPassword', async (_evt, userId: number, newPassword: string) => {
    if (ctx.isClientMode()) {
      await ctx.ensureRemoteClient().resetUserPassword(userId, newPassword);
      return;
    }
    const actor = ctx.requireHostAdmin();
    resetUserPassword(ctx.ensureHostDb(), userId, newPassword, {
      userId: actor.id,
      username: actor.username,
      clientIp: '127.0.0.1',
    });
  });

  ipcMain.handle('users:delete', async (_evt, userId: number) => {
    if (ctx.isClientMode()) {
      await ctx.ensureRemoteClient().deleteUser(userId);
      return;
    }
    const actor = ctx.requireHostAdmin();
    if (actor.id === userId) {
      throw new Error('Tidak dapat menghapus akun yang sedang aktif digunakan.');
    }
    deleteUserAccount(ctx.ensureHostDb(), userId, {
      userId: actor.id,
      username: actor.username,
      clientIp: '127.0.0.1',
    });
  });

  ipcMain.handle(
    'audit:query',
    (_evt, search?: string, action?: string, page?: number, pageSize?: number) => {
      if (ctx.isClientMode()) {
        return ctx.ensureRemoteClient().queryAuditTrail(search, action, page, pageSize);
      }
      ctx.requireHostAdmin();
      return queryAuditTrail(ctx.ensureHostDb(), search, action, page, pageSize);
    },
  );
}
