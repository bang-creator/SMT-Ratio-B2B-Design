import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const ROOT = process.cwd();
const PORT = Number(process.env.PORT || 4173);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.pdf': 'application/pdf',
};

const makeEtag = (stat) => `W/"${stat.size.toString(16)}-${Math.trunc(stat.mtimeMs).toString(16)}"`;

const resolveSafePath = (rawUrlPath) => {
  let decoded;
  try {
    decoded = decodeURIComponent(rawUrlPath);
  } catch {
    return null;
  }
  const rel = decoded === '/' ? '/smt-ratio-prototype.html' : decoded;
  const full = path.resolve(ROOT, `.${rel}`);
  if (full !== ROOT && !full.startsWith(`${ROOT}${path.sep}`)) {
    return null;
  }
  return full;
};

const isNotModified = (req, etag, mtimeMs) => {
  const inm = req.headers['if-none-match'];
  if (inm) {
    const tags = inm.split(',').map((s) => s.trim());
    if (tags.includes('*') || tags.includes(etag)) return true;
    return false;
  }
  const ims = req.headers['if-modified-since'];
  if (ims) {
    const imsMs = Date.parse(ims);
    if (Number.isFinite(imsMs) && Math.floor(mtimeMs / 1000) * 1000 <= imsMs) {
      return true;
    }
  }
  return false;
};

const parseRange = (header, size) => {
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(header || '').trim());
  if (!m) return null;
  let start = m[1] === '' ? NaN : Number(m[1]);
  let end = m[2] === '' ? NaN : Number(m[2]);
  if (Number.isNaN(start) && Number.isNaN(end)) return null;
  if (Number.isNaN(start)) {
    const suffix = end;
    if (suffix <= 0) return null;
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else if (Number.isNaN(end)) {
    end = size - 1;
  }
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start >= size || end < start) {
    return null;
  }
  return { start, end: Math.min(end, size - 1) };
};

const createHandler = () => (req, res) => {
  const method = req.method || 'GET';
  if (method !== 'GET' && method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8', Allow: 'GET, HEAD' });
    res.end('Method Not Allowed');
    return;
  }

  let urlPath = '/';
  try {
    urlPath = new URL(req.url || '/', 'http://127.0.0.1').pathname;
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }

  if (urlPath === '/favicon.ico') {
    res.writeHead(204, { 'Cache-Control': 'public, max-age=86400' });
    res.end();
    return;
  }

  const filePath = resolveSafePath(urlPath);
  if (!filePath) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-cache' });
      res.end('Not Found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME[ext] || 'application/octet-stream';
    const etag = makeEtag(stat);
    const lastModified = new Date(stat.mtimeMs).toUTCString();
    const isAsset = urlPath.startsWith('/assets/');
    const cacheControl = isAsset ? 'public, max-age=3600' : 'no-cache';

    const baseHeaders = {
      'Content-Type': contentType,
      ETag: etag,
      'Last-Modified': lastModified,
      'Cache-Control': cacheControl,
      'Accept-Ranges': 'bytes',
    };

    if (isNotModified(req, etag, stat.mtimeMs)) {
      res.writeHead(304, {
        ETag: etag,
        'Last-Modified': lastModified,
        'Cache-Control': cacheControl,
      });
      res.end();
      return;
    }

    const rangeHeader = req.headers.range;
    if (rangeHeader && stat.size > 0) {
      const range = parseRange(rangeHeader, stat.size);
      if (!range) {
        res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
        res.end();
        return;
      }
      const chunkLength = range.end - range.start + 1;
      res.writeHead(206, {
        ...baseHeaders,
        'Content-Range': `bytes ${range.start}-${range.end}/${stat.size}`,
        'Content-Length': String(chunkLength),
      });
      if (method === 'HEAD') {
        res.end();
        return;
      }
      const stream = fs.createReadStream(filePath, { start: range.start, end: range.end });
      stream.on('error', () => {
        if (!res.headersSent) res.writeHead(500);
        res.end();
      });
      res.on('close', () => stream.destroy());
      stream.pipe(res);
      return;
    }

    res.writeHead(200, {
      ...baseHeaders,
      'Content-Length': String(stat.size),
    });
    if (method === 'HEAD') {
      res.end();
      return;
    }
    const stream = fs.createReadStream(filePath);
    stream.on('error', () => {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
    res.on('close', () => stream.destroy());
    stream.pipe(res);
  });
};

const attachServer = (host, required) => new Promise((resolve, reject) => {
  const server = http.createServer(createHandler());
  server.keepAliveTimeout = 5000;
  server.headersTimeout = 10000;
  server.on('error', (err) => {
    if (!required) {
      console.warn(`[dev-server] skipped ${host}:${PORT} (${err.code})`);
      resolve(null);
      return;
    }
    reject(err);
  });
  server.listen(PORT, host, () => {
    const addr = host.includes(':') ? `[${host}]` : host;
    console.log(`[dev-server] listening http://${addr}:${PORT}/smt-ratio-prototype.html`);
    resolve(server);
  });
});

const servers = [];
const v4 = await attachServer('127.0.0.1', true);
if (v4) servers.push(v4);
const v6 = await attachServer('::1', false);
if (v6) servers.push(v6);

const shutdown = () => {
  let pending = servers.length;
  if (!pending) process.exit(0);
  for (const srv of servers) {
    srv.close(() => {
      pending -= 1;
      if (pending === 0) process.exit(0);
    });
  }
  setTimeout(() => process.exit(0), 2000).unref();
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
