import net from 'node:net';

const MARSTEK_MODBUS_ENTRY_ID = '01MAP6K778XSR193YJHERMJJ7E';
const DEFAULT_MARSTEK_HOST = '192.168.1.47';
const DEFAULT_MARSTEK_PORT = 502;
const UNIT_ID = 1;
const REGISTER_TIMEOUT_MS = 6500;

export const MARSTEK_REG = {
  RS485_CONTROL: 42000,
  FORCE_MODE: 42010,
  SET_CHARGE_POWER: 42020,
  MAX_DISCHARGE_POWER: 44003,
} as const;

export const MARSTEK_VAL = {
  RS485_ON: 0x55aa,
  RS485_OFF: 0x55bb,
  FORCE_STANDBY: 0,
  FORCE_CHARGE: 1,
} as const;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function haSetEntryDisabled(haUrl: string, haToken: string, disabledBy: 'user' | null): Promise<void> {
  const wsUrl = haUrl.replace(/^http/i, 'ws') + '/api/websocket';
  return new Promise((resolve, reject) => {
    let settled = false;
    const ws = new WebSocket(wsUrl);
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        try {
          ws.close();
        } catch {
          // ignore
        }
        reject(new Error('HA WebSocket time-out'));
      }
    }, 8000);

    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        ws.close();
      } catch {
        // ignore
      }
      if (err) reject(err);
      else resolve();
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as { type?: string; id?: number; success?: boolean };
        if (msg.type === 'auth_required') {
          ws.send(JSON.stringify({ type: 'auth', access_token: haToken }));
        } else if (msg.type === 'auth_invalid') {
          finish(new Error('HA auth geweigerd'));
        } else if (msg.type === 'auth_ok') {
          ws.send(
            JSON.stringify({
              id: 1,
              type: 'config_entries/disable',
              entry_id: MARSTEK_MODBUS_ENTRY_ID,
              disabled_by: disabledBy,
            }),
          );
        } else if (msg.id === 1) {
          finish(msg.success ? undefined : new Error('config_entries/disable mislukt'));
        }
      } catch (e) {
        finish(e instanceof Error ? e : new Error('Ongeldig HA WS-antwoord'));
      }
    };
    ws.onerror = () => finish(new Error('HA WebSocket fout'));
  });
}

function writeSingleRegister(sock: net.Socket, tid: number, reg: number, value: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = Buffer.alloc(12);
    req.writeUInt16BE(tid, 0);
    req.writeUInt16BE(0, 2); // Protocol ID = 0 (Modbus TCP)
    req.writeUInt16BE(6, 4); // Remaining length = 6 bytes
    req.writeUInt8(UNIT_ID, 6);
    req.writeUInt8(0x06, 7); // FC 06 = Write Single Holding Register
    req.writeUInt16BE(reg, 8);
    req.writeUInt16BE(value & 0xffff, 10);

    let acc = Buffer.alloc(0);

    const cleanup = () => {
      clearTimeout(timer);
      sock.off('data', onData);
      sock.off('close', onClose);
      sock.off('error', onErr);
    };

    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(`Modbus timeout bij schrijven naar register ${reg}`));
    }, REGISTER_TIMEOUT_MS);

    const onClose = () => {
      cleanup();
      reject(new Error(`Modbus verbinding gesloten bij register ${reg}`));
    };

    const onErr = (err: Error) => {
      cleanup();
      reject(err);
    };

    const onData = (chunk: Buffer) => {
      acc = Buffer.concat([acc, chunk]);
      // Parse één of meerdere MBAP-frames en match op onze transaction ID.
      while (acc.length >= 6) {
        const frameTid = acc.readUInt16BE(0);
        const pduLen = acc.readUInt16BE(4);
        const totalLen = 6 + pduLen;
        if (acc.length < totalLen) return;
        const frame = acc.subarray(0, totalLen);
        acc = acc.subarray(totalLen);

        if (frameTid !== tid) continue;
        const fc = frame[7];
        if (fc === 0x86) {
          const code = frame[8] ?? 0;
          cleanup();
          reject(new Error(`Marstek Modbus exception 0x${code.toString(16)} op register ${reg}`));
          return;
        }
        if (fc === 0x06) {
          cleanup();
          resolve();
          return;
        }
      }
    };

    sock.on('data', onData);
    sock.on('close', onClose);
    sock.on('error', onErr);
    sock.write(req);
  });
}

/**
 * Schrijft rechtstreeks naar de Marstek Venus E via Modbus TCP (192.168.1.47:502) met ruime 6,5s timeout.
 * Pauzeert de HA `marstek_modbus`-integratie tijdelijk en schakelt haar in `finally` altijd weer in,
 * zodat de CH395-ethernetmodule nooit 2 clients tegelijk krijgt.
 */
export async function writeMarstekRegistersDirect(
  haUrl: string,
  haToken: string,
  writes: { reg: number; value: number }[],
): Promise<void> {
  const host = process.env.MARSTEK_MODBUS_HOST || DEFAULT_MARSTEK_HOST;
  const port = Number(process.env.MARSTEK_MODBUS_PORT) || DEFAULT_MARSTEK_PORT;

  await haSetEntryDisabled(haUrl, haToken, 'user');
  await sleep(2200);

  let sock: net.Socket | null = null;
  try {
    sock = new net.Socket();
    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error(`Kan niet verbinden met Marstek op ${host}:${port}`)), 5000);
      sock!.connect(port, host, () => {
        clearTimeout(t);
        resolve();
      });
      sock!.once('error', (err) => {
        clearTimeout(t);
        reject(err);
      });
    });

    let tid = 100;
    for (const w of writes) {
      let ok = false;
      let lastErr: unknown = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          await writeSingleRegister(sock, tid++, w.reg, w.value);
          ok = true;
          break;
        } catch (err) {
          lastErr = err;
          await sleep(600);
        }
      }
      if (!ok) throw lastErr instanceof Error ? lastErr : new Error('Directe Modbus-schrijfactie mislukt');
      await sleep(500);
    }
  } finally {
    if (sock) {
      try {
        sock.destroy();
      } catch {
        // ignore
      }
    }
    await sleep(800);
    await haSetEntryDisabled(haUrl, haToken, null).catch((err) => {
      console.error('Kon marstek_modbus niet automatisch heractiveren', err);
    });
  }
}
