// Minimal request/response surface for the starter handlers, inside one disposable worker.
export { registerRoutes as serve, registerRoutes as serveLocal };
export class InvalidInput extends Error {}
export class Failure extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export function input(schema, value) {
  const result = schema.safeParse(value);
  if (!result.success) throw new Failure(400, 'Invalid request. Check the required fields.');
  return result.data;
}

export function requireRole(user, ...allowed) {
  if (!allowed.includes(user.role)) throw new Failure(403, 'Your role cannot perform this action.');
}

// A worker owns one connection. The mailbox serializes requests, including multi-query writes.
export async function transaction(pool, run) {
  await pool.query('BEGIN');
  try {
    const result = await run(pool);
    await pool.query('COMMIT');
    return result;
  } catch (error) {
    await pool.query('ROLLBACK');
    throw error;
  }
}

export function registerRoutes(kind, register, options = {}) {
  return async db => {
    const routes = [];
    const app = {};
    for (const method of ['get','post','put','patch','delete']) {
      app[method] = (path, handle) => routes.push({ method: method.toUpperCase(), parts: path.split('/'), handle });
    }
    options.publicRoutes?.(app, db);
    await register(app, db);
    return async function request({ path, method = 'GET', body, user }) {
      const url = new URL('/api/' + path, 'https://local.invalid');
      const parts = url.pathname.split('/');
      const match = routes.find(r => r.method === method && r.parts.length === parts.length &&
        r.parts.every((part,i) => part.startsWith(':') || part === parts[i]));
      if (!match) throw new Failure(404, 'No ' + method + ' route for ' + kind + ' at ' + path);
      const params = {};
      match.parts.forEach((part,i) => {
        if (part.startsWith(':')) params[part.slice(1)] = decodeURIComponent(parts[i]);
      });
      const result = { status: 200 };
      const res = {
        locals: { user },
        status(status) { result.status = status; return this; },
        type(type) { result.type = type; return this; },
        attachment(name) { result.filename = name; return this; },
        json(data) { result.data = data; },
        send(data) { result.data = data; },
      };
      // Structured cloning retains undefined keys that JSON requests omit.
      const payload = body === undefined ? undefined : JSON.parse(JSON.stringify(body));
      await match.handle({ params, query: Object.fromEntries(url.searchParams), body:payload }, res);
      if (result.status >= 400) throw new Failure(result.status, result.data?.error ?? 'Request failed.');
      // Match Express date serialization and undefined-field handling.
      return JSON.parse(JSON.stringify(result, (_, v) => typeof v === 'bigint' ? String(v) : v));
    };
  };
}
