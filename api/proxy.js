import https from 'https';
import { URL } from 'url';

export const config = {
  api: {
    bodyParser: false
  }
};

const UPSTREAM_ORIGIN = 'https://prod-api.nnlone.com';

function toggleTrailingSlash(subPath) {
  const [p, q] = String(subPath || '/').split('?');
  if (!p || p === '/') return subPath;
  const toggled = p.endsWith('/') ? p.slice(0, -1) : `${p}/`;
  return q ? `${toggled}?${q}` : toggled;
}

function normalizeUpstreamSubpath(rawReqUrl = '/') {
  const parsed = new URL(String(rawReqUrl || '/'), 'http://localhost');
  const proxyPath = parsed.searchParams.get('__proxy_path');
  const exactNoSlash = parsed.searchParams.get('__exact') === '1';
  parsed.searchParams.delete('__exact');

  let pathname;
  if (proxyPath !== null) {
    parsed.searchParams.delete('__proxy_path');
    pathname = '/' + proxyPath.replace(/^\/+/, '');
  } else {
    pathname = parsed.pathname.replace(/^\/api(?=\/|$)/i, '') || '/';
    if (!pathname.startsWith('/')) pathname = '/' + pathname;
  }

  // Legacy DRF routes expect trailing slash unless NNL 1.172 non-slash route is flagged
  const hasExtension = /\.[a-z0-9]{1,8}$/i.test(pathname);
  if (!exactNoSlash && pathname !== '/' && !pathname.endsWith('/') && !hasExtension) {
    pathname += '/';
  }

  const qs = parsed.searchParams.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

function collectRequestBody(req) {
  return new Promise((resolve, reject) => {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
      return resolve(null);
    }
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(chunks.length ? Buffer.concat(chunks) : null));
    req.on('error', reject);
  });
}

function forwardRequest(targetUrl, method, headers, bodyBuf, redirectsLeft = 3) {
  return new Promise((resolve, reject) => {
    const req = https.request(
      targetUrl,
      { method, headers },
      (upRes) => {
        const status = upRes.statusCode || 502;
        const loc = upRes.headers?.location;
        if ([301, 302, 307, 308].includes(status) && loc && redirectsLeft > 0) {
          upRes.resume();
          const nextUrl = new URL(loc, UPSTREAM_ORIGIN).toString();
          const nextMethod = (status === 301 || status === 302) && method === 'POST' ? 'GET' : method;
          const nextBody = nextMethod === 'GET' ? null : bodyBuf;
          forwardRequest(nextUrl, nextMethod, headers, nextBody, redirectsLeft - 1)
            .then(resolve)
            .catch(reject);
          return;
        }
        const resChunks = [];
        upRes.on('data', (c) => resChunks.push(c));
        upRes.on('end', () => resolve({
          status,
          headers: upRes.headers || {},
          body: Buffer.concat(resChunks)
        }));
      }
    );
    req.setTimeout(25000, () => req.destroy(new Error('Upstream timeout')));
    req.on('error', reject);
    if (bodyBuf && bodyBuf.length > 0) {
      req.write(bodyBuf);
    }
    req.end();
  });
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  try {
    const bodyBuf = await collectRequestBody(req);
    const subPath = normalizeUpstreamSubpath(req.url || '/');
    const targetUrl = new URL(subPath, UPSTREAM_ORIGIN).toString();

    const forwardHeaders = {};
    for (const [k, v] of Object.entries(req.headers || {})) {
      if (v === undefined) continue;
      const lk = k.toLowerCase();
      if (
        lk === 'host' ||
        lk === 'origin' ||
        lk === 'referer' ||
        lk === 'connection' ||
        lk === 'content-length' ||
        lk.startsWith('x-vercel-') ||
        lk.startsWith('x-forwarded-') ||
        lk.startsWith('x-real-') ||
        lk === 'forwarded'
      ) {
        continue;
      }
      forwardHeaders[lk] = v;
    }
    forwardHeaders['origin'] = UPSTREAM_ORIGIN;
    forwardHeaders['referer'] = `${UPSTREAM_ORIGIN}/`;
    if (bodyBuf && bodyBuf.length > 0) {
      forwardHeaders['content-length'] = String(bodyBuf.length);
    }

    let result = await forwardRequest(targetUrl, req.method || 'GET', forwardHeaders, bodyBuf);
    if (result.status === 404) {
      const altSubPath = toggleTrailingSlash(subPath);
      if (altSubPath !== subPath) {
        const altUrl = new URL(altSubPath, UPSTREAM_ORIGIN).toString();
        const altRes = await forwardRequest(altUrl, req.method || 'GET', forwardHeaders, bodyBuf);
        if (altRes.status !== 404) {
          result = altRes;
        }
      }
    }

    res.statusCode = result.status;
    for (const [k, v] of Object.entries(result.headers)) {
      if (v === undefined) continue;
      const lk = k.toLowerCase();
      if (lk === 'transfer-encoding' || lk === 'connection' || lk === 'content-length') continue;
      res.setHeader(k, v);
    }
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', '*');
    res.setHeader('Cache-Control', 'no-store');
    res.end(result.body);
  } catch (err) {
    console.error('[API Proxy Error]', err?.message || err);
    if (!res.headersSent) {
      res.statusCode = 502;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'API Gateway proxy error', message: err?.message || 'Upstream unavailable' }));
    }
  }
}
