import type { Request, RequestHandler } from 'express';

// Express 5 re-parses req.query on every access, so overwrite it on the instance
const setQuery = (req: Request, value: unknown) =>
  Object.defineProperty(req, 'query', { value, writable: true, configurable: true, enumerable: true });

export const cors =
  (origin: string): RequestHandler =>
  (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    if (req.method !== 'OPTIONS') return next();
    res.setHeader('Access-Control-Allow-Methods', 'GET,HEAD,PUT,PATCH,POST,DELETE');
    const headers = req.headers['access-control-request-headers'];
    if (headers) res.setHeader('Access-Control-Allow-Headers', headers);
    res.sendStatus(204);
  };

export const logger: RequestHandler = (req, res, next) => {
  const start = performance.now();
  res.on('finish', () => {
    const ms = (performance.now() - start).toFixed(3);
    console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${ms} ms - ${res.getHeader('content-length') ?? '-'}`);
  });
  next();
};

export const rateLimit = ({ max, windowMs, message }: { max: number; windowMs: number; message: string }): RequestHandler => {
  const hits = new Map<string, { count: number; reset: number }>();
  setInterval(() => {
    const now = Date.now();
    for (const [key, hit] of hits) if (hit.reset <= now) hits.delete(key);
  }, windowMs).unref();

  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip ?? '';
    let hit = hits.get(key);
    if (!hit || hit.reset <= now) hits.set(key, (hit = { count: 0, reset: now + windowMs }));
    hit.count++;
    res.setHeader('RateLimit-Limit', max);
    res.setHeader('RateLimit-Remaining', Math.max(0, max - hit.count));
    res.setHeader('RateLimit-Reset', Math.ceil((hit.reset - now) / 1000));
    if (hit.count > max) return void res.status(429).send(message);
    next();
  };
};

export const parseCookies: RequestHandler = (req, _res, next) => {
  const cookies: Record<string, string> = {};
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const key = part.slice(0, i).trim();
    const value = part.slice(i + 1).trim().replace(/^"|"$/g, '');
    try {
      cookies[key] = decodeURIComponent(value);
    } catch {
      cookies[key] = value;
    }
  }
  req.cookies = cookies;
  next();
};

// Remove keys starting with '$' or containing '.' to prevent NoSQL operator injection
const stripOperators = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(stripOperators);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !key.startsWith('$') && !key.includes('.'))
      .map(([key, val]) => [key, stripOperators(val)])
  );
};

export const mongoSanitize: RequestHandler = (req, _res, next) => {
  if (req.body) req.body = stripOperators(req.body);
  req.params = stripOperators(req.params) as Request['params'];
  setQuery(req, stripOperators(req.query));
  next();
};

// Prevent HTTP parameter pollution: keep only the last value of repeated query params
export const hpp =
  ({ whitelist = [] }: { whitelist?: string[] } = {}): RequestHandler =>
  (req, _res, next) => {
    const query = Object.fromEntries(
      Object.entries(req.query).map(([key, val]) => [
        key,
        Array.isArray(val) && !whitelist.includes(key) ? val.at(-1) : val,
      ])
    );
    setQuery(req, query);
    next();
  };
