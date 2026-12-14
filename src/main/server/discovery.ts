import dgram from 'node:dgram';
import os from 'node:os';
import type { DiscoveredHost } from '../../shared/types';

const DISCOVERY_PORT = 41234;
const DISCOVER_REQUEST = 'INVENTORY_REPORT_DISCOVER_V1';
const DISCOVER_MAGIC = 'INVENTORY_REPORT_HOST_V1';

export function getLocalLanIps(): string[] {
  const ifaces = os.networkInterfaces();
  const ips: string[] = [];

  for (const name of Object.keys(ifaces)) {
    const entries = ifaces[name] ?? [];
    for (const info of entries) {
      if (info.family === 'IPv4' && !info.internal) {
        ips.push(info.address);
      }
    }
  }

  return Array.from(new Set(ips));
}

function getSubnetBroadcastAddresses(): string[] {
  const ifaces = os.networkInterfaces();
  const broadcasts = new Set<string>(['255.255.255.255']);

  for (const name of Object.keys(ifaces)) {
    const entries = ifaces[name] ?? [];
    for (const info of entries) {
      if (info.family === 'IPv4' && !info.internal && info.netmask) {
        const ipParts = info.address.split('.').map(Number);
        const maskParts = info.netmask.split('.').map(Number);
        if (ipParts.length === 4 && maskParts.length === 4) {
          const bcast = ipParts
            .map((oct, idx) => (oct | (~maskParts[idx] & 255)) & 255)
            .join('.');
          broadcasts.add(bcast);
        }
      }
    }
  }

  return Array.from(broadcasts);
}

export function startUdpDiscoveryResponder(
  getMeta: () => { name: string; version: string; port: number; lanEnabled: boolean },
): { stop: () => void } {
  const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });

  socket.on('message', (msg, rinfo) => {
    const text = msg.toString('utf-8').trim();
    if (text !== DISCOVER_REQUEST) return;

    const meta = getMeta();
    if (!meta.lanEnabled) return;

    const response = Buffer.from(
      JSON.stringify({
        magic: DISCOVER_MAGIC,
        name: meta.name,
        version: meta.version,
        port: meta.port,
      }),
      'utf-8',
    );

    socket.send(response, rinfo.port, rinfo.address, () => {
      // Ignore transient send errors
    });
  });

  socket.on('error', () => {
    // Graceful fallback if UDP port is already bound by another instance
  });

  try {
    socket.bind(DISCOVERY_PORT);
  } catch {
    // Ignore bind failures
  }

  return {
    stop: () => {
      try {
        socket.close();
      } catch {
        // Ignore close errors
      }
    },
  };
}

export function scanLanHosts(timeoutMs = 1400): Promise<DiscoveredHost[]> {
  return new Promise((resolve) => {
    const found = new Map<string, DiscoveredHost>();
    const socket = dgram.createSocket('udp4');
    let settled = false;

    const finish = () => {
      if (settled) return;
      settled = true;
      try {
        socket.close();
      } catch {
        // Ignore
      }
      resolve(Array.from(found.values()));
    };

    socket.on('message', (msg, rinfo) => {
      try {
        const parsed = JSON.parse(msg.toString('utf-8')) as {
          magic?: string;
          name?: string;
          version?: string;
          port?: number;
        };
        if (parsed.magic !== DISCOVER_MAGIC || !parsed.port) return;
        const url = `http://${rinfo.address}:${parsed.port}`;
        found.set(url, {
          name: parsed.name || 'Inventory Report Host',
          ip: rinfo.address,
          port: parsed.port,
          url,
          version: parsed.version || '1.0.0',
        });
      } catch {
        // Ignore malformed UDP responses
      }
    });

    socket.on('error', () => {
      finish();
    });

    socket.bind(0, () => {
      try {
        socket.setBroadcast(true);
        const payload = Buffer.from(DISCOVER_REQUEST, 'utf-8');
        const targets = getSubnetBroadcastAddresses();
        for (const addr of targets) {
          socket.send(payload, DISCOVERY_PORT, addr, () => {
            // Ignore send error
          });
        }
      } catch {
        // Ignore broadcast setup errors
      }
    });

    setTimeout(finish, timeoutMs);
  });
}
