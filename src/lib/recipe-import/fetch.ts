import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import zlib from 'node:zlib';
import { isBlockedAddress, parseHttpUrl } from './shared';

/** Fout met een melding die veilig aan de gebruiker getoond mag worden. */
export class ImportError extends Error {
  status: number;
  constructor(message: string, status = 422) {
    super(message);
    this.status = status;
  }
}

export interface FetchOptions {
  maxBytes: number;
  accept: string;
  timeoutMs?: number;
}

export interface FetchResult {
  url: string;
  contentType: string;
  body: Buffer;
}

const MAX_REDIRECTS = 5;

// Controleert elk opgelost IP-adres op het moment van verbinden. Daardoor werkt ook
// DNS-rebinding niet: we verbinden enkel met adressen die we net gecontroleerd hebben.
const guardedLookup = ((hostname: string, options: dns.LookupOptions, callback: (...args: unknown[]) => void) => {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err);
    const list = addresses as dns.LookupAddress[];
    if (list.length === 0 || list.some((a) => isBlockedAddress(a.address))) {
      return callback(new ImportError('Deze link is niet toegestaan', 400));
    }
    if (options.all) return callback(null, list);
    return callback(null, list[0].address, list[0].family);
  });
}) as unknown as net.LookupFunction;

interface RawResponse {
  status: number;
  location?: string;
  contentType: string;
  body: Buffer;
}

function requestOnce(url: URL, opts: FetchOptions): Promise<RawResponse> {
  return new Promise((resolve, reject) => {
    const timeoutMs = opts.timeoutMs ?? 12000;
    const lib = url.protocol === 'https:' ? https : http;
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn();
    };

    const req = lib.request(
      url,
      {
        method: 'GET',
        lookup: guardedLookup,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; HomeInventoryRecipeImport/1.0)',
          Accept: opts.accept,
          'Accept-Language': 'nl,en;q=0.8',
          'Accept-Encoding': 'gzip, deflate, br',
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400) {
          res.resume();
          finish(() => resolve({ status, location: res.headers.location, contentType: '', body: Buffer.alloc(0) }));
          return;
        }

        let stream: NodeJS.ReadableStream = res;
        const encoding = String(res.headers['content-encoding'] ?? '').toLowerCase();
        if (encoding === 'gzip') stream = res.pipe(zlib.createGunzip());
        else if (encoding === 'deflate') stream = res.pipe(zlib.createInflate());
        else if (encoding === 'br') stream = res.pipe(zlib.createBrotliDecompress());

        const chunks: Buffer[] = [];
        let size = 0;
        stream.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > opts.maxBytes) {
            req.destroy(new ImportError('De pagina of afbeelding is te groot'));
            return;
          }
          chunks.push(chunk);
        });
        stream.on('end', () =>
          finish(() => resolve({
            status,
            contentType: String(res.headers['content-type'] ?? ''),
            body: Buffer.concat(chunks),
          })),
        );
        stream.on('error', (err) => finish(() => reject(err)));
      },
    );

    const timer = setTimeout(() => req.destroy(new ImportError('De website reageert te traag', 504)), timeoutMs);
    req.on('error', (err) => finish(() => reject(err)));
    req.end();
  });
}

/**
 * Haalt een publieke pagina of afbeelding op, met bescherming tegen verzoeken naar
 * interne adressen, beperkte grootte, een timeout en gecontroleerde redirects.
 */
export async function fetchLimited(input: string, opts: FetchOptions): Promise<FetchResult> {
  let current = input;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const url = parseHttpUrl(current);
    if (!url) throw new ImportError('Dit is geen geldige http(s)-link', 400);

    // IP-adressen in de link worden niet via DNS opgelost, dus controleren we ze hier.
    const host = url.hostname.replace(/^\[|\]$/g, '');
    if (net.isIP(host) && isBlockedAddress(host)) {
      throw new ImportError('Deze link is niet toegestaan', 400);
    }

    let res: RawResponse;
    try {
      res = await requestOnce(url, opts);
    } catch (err) {
      if (err instanceof ImportError) throw err;
      throw new ImportError('De website is niet bereikbaar');
    }

    if (res.status >= 300 && res.status < 400 && res.location) {
      try {
        current = new URL(res.location, url).toString();
      } catch {
        throw new ImportError('De website stuurt door naar een ongeldige link');
      }
      continue;
    }
    if (res.status >= 400) {
      throw new ImportError(
        res.status === 403 || res.status === 401
          ? 'De website laat het ophalen van dit recept niet toe'
          : `De website gaf een fout (${res.status})`,
      );
    }
    return { url: url.toString(), contentType: res.contentType, body: res.body };
  }
  throw new ImportError('Te veel doorverwijzingen');
}
