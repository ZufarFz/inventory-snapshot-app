import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { FirewallStatusInfo } from '../../shared/types';

const execFileAsync = promisify(execFile);

function escapePsSingleQuoted(value: string): string {
  return value.replace(/'/g, "''");
}

function encodePsCommand(script: string): string {
  return Buffer.from(script, 'utf16le').toString('base64');
}

function parseNetshFirewallOutput(
  stdout: string,
  exePath: string,
): { blocked: boolean; allowed: boolean } {
  const targetExe = exePath.trim().toLowerCase();
  const blocks = stdout.split(/\r?\n\s*\r?\n/);

  let blocked = false;
  let hasAllow = false;

  for (const block of blocks) {
    if (!block.includes('Rule Name:')) continue;
    let enabled = '';
    let program = '';
    let action = '';

    for (const line of block.split(/\r?\n/)) {
      const idx = line.indexOf(':');
      if (idx === -1) continue;
      const key = line.slice(0, idx).trim().toLowerCase();
      const val = line.slice(idx + 1).trim();
      if (key === 'enabled') enabled = val.toLowerCase();
      else if (key === 'program') program = val.toLowerCase();
      else if (key === 'action') action = val.toLowerCase();
    }

    if (enabled === 'yes' && program === targetExe) {
      if (action === 'block') blocked = true;
      else if (action === 'allow') hasAllow = true;
    }
  }

  return { blocked, allowed: hasAllow && !blocked };
}

export async function getHostFirewallStatus(exePath: string): Promise<FirewallStatusInfo> {
  if (process.platform !== 'win32') {
    return { supported: false, blocked: false, allowed: true, exePath };
  }

  try {
    const { stdout } = await execFileAsync(
      'netsh',
      ['advfirewall', 'firewall', 'show', 'rule', 'name=all', 'dir=in', 'verbose'],
      { timeout: 8000, maxBuffer: 10 * 1024 * 1024 },
    );
    const { blocked, allowed } = parseNetshFirewallOutput(stdout, exePath);
    return {
      supported: true,
      blocked,
      allowed,
      exePath,
      message: blocked
        ? 'Windows Firewall memblokir koneksi masuk untuk aplikasi ini.'
        : allowed
          ? 'Windows Firewall sudah mengizinkan koneksi masuk.'
          : 'Izin Windows Firewall belum terdaftar untuk aplikasi ini.',
    };
  } catch {
    return {
      supported: true,
      blocked: false,
      allowed: true,
      exePath,
    };
  }
}

export async function repairHostFirewall(
  exePath: string,
  port: number,
): Promise<FirewallStatusInfo> {
  if (process.platform !== 'win32') {
    return { supported: false, blocked: false, allowed: true, exePath };
  }

  const safePort = Math.max(1024, Math.min(65535, Math.floor(port)));
  const escapedExe = escapePsSingleQuoted(exePath);

  const elevatedScript = `
    $exe = '${escapedExe}'
    Get-NetFirewallApplicationFilter -ErrorAction SilentlyContinue |
      Where-Object { $_.Program -eq $exe } |
      Get-NetFirewallRule -ErrorAction SilentlyContinue |
      Remove-NetFirewallRule -ErrorAction SilentlyContinue
    Remove-NetFirewallRule -DisplayName 'Inventory Report App','Inventory Report App TCP','Inventory Report App UDP','Inventory Report LAN','Inventory Report LAN Discovery' -ErrorAction SilentlyContinue
    New-NetFirewallRule -DisplayName 'Inventory Report App TCP' -Direction Inbound -Action Allow -Program $exe -Protocol TCP -Profile Any -Enabled True | Out-Null
    New-NetFirewallRule -DisplayName 'Inventory Report App UDP' -Direction Inbound -Action Allow -Program $exe -Protocol UDP -Profile Any -Enabled True | Out-Null
    New-NetFirewallRule -DisplayName 'Inventory Report LAN' -Direction Inbound -Action Allow -Protocol TCP -LocalPort ${safePort} -Profile Any -Enabled True | Out-Null
    New-NetFirewallRule -DisplayName 'Inventory Report LAN Discovery' -Direction Inbound -Action Allow -Protocol UDP -LocalPort 41234 -Profile Any -Enabled True | Out-Null
  `;

  const encodedInner = encodePsCommand(elevatedScript);
  const launcherScript = `Start-Process -FilePath 'powershell.exe' -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-EncodedCommand','${encodedInner}'`;

  await execFileAsync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-EncodedCommand', encodePsCommand(launcherScript)],
    { timeout: 30000 },
  );

  return getHostFirewallStatus(exePath);
}
