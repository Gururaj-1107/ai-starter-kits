import {blueprintSchema,blueprintLimit} from '../catalog/blueprint.mjs';
import { z } from 'zod';

const version = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const draftSchema = z.strictObject({
  blueprint:blueprintSchema.optional(),
  schemaVersion: z.literal(1), configuration: z.string().max(100), brief: z.string().max(1500),
  tasks: z.array(z.strictObject({ text: z.string().trim().min(1).max(700), area: z.string().max(100).optional(),
    checks: z.array(z.string().max(300)).max(8) })).max(8),
 }).refine(draft=>!draft.blueprint||(draft.configuration===draft.blueprint.configuration&&
  new TextEncoder().encode(JSON.stringify(draft.blueprint)).length<=blueprintLimit));
const createSchema = z.strictObject({ title: z.string().trim().min(1).max(100), draft: draftSchema });
const updateSchema = createSchema.extend({ version });
const restoreSchema = z.strictObject({ version, restoreVersion: version });
const MAX_BYTES = 32 * 1024;
const fields = 'id, title, draft, version, updated_at AS updatedAt';
const detail = (record) => ({ ...record, draft: JSON.parse(record.draft) });
export const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });

export async function readInput(request, schema, limit = MAX_BYTES) {
  if (!request.headers.get('content-type')?.split(';')[0].match(/^application\/json$/i)) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0;
  let text = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) { await reader.cancel(); return null; }
      text += decoder.decode(value, { stream: true });
    }
    const parsed = schema.safeParse(JSON.parse(text + decoder.decode()));
    return parsed.success ? parsed.data : null;
  } catch { return null; }
}

export async function handleProjects(request, db, owner, supported) {
  const url = new URL(request.url);
  const match = /^\/api\/v1\/projects(?:\/([0-9a-f-]{36})(?:\/(versions|restore))?)?$/.exec(url.pathname);
  if (!match) return json({ error: 'Not found.' }, 404);
  if (!owner) return json({ error: 'Sign in to access saved projects.' }, 401);
  const [, id, action] = match;
  const method = request.method;
  const statement = (sql, ...params) => db.prepare(sql).bind(...params);
  const lookup = () => statement(`SELECT ${fields} FROM projects WHERE id = ? AND owner_id = ?`, id, owner).first();
  if (method === 'GET') {
    if (!id) {
      if(url.searchParams.get('dashboard')==='1'){
        const {results}=await statement('SELECT '+fields+' FROM projects WHERE owner_id=? ORDER BY updated_at DESC,id LIMIT 25',owner).all();
        return json({projects:results.map(detail)});
      }
      const { results } = await statement('SELECT id, title, version, updated_at AS updatedAt FROM projects WHERE owner_id = ? ORDER BY updated_at DESC, id LIMIT 25', owner).all();
      return json({ projects: results });
    }
    const current = await lookup();
    if (!current || action === 'restore') return json({ error: 'Not found.' }, 404);
    if (!action) return json(detail(current));
    const { results } = await statement('SELECT version, title, updated_at AS updatedAt FROM project_versions WHERE project_id = ? ORDER BY version DESC', id).all();
    return json({ versions: results });
  }
  if (request.headers.get('origin') !== url.origin) return json({ error: 'Request origin is not allowed.' }, 403);
  const creating = !id && method === 'POST';
  const updating = id && !action && method === 'PUT';
  const restoring = id && action === 'restore' && method === 'POST';
  const deleting = id && !action && method === 'DELETE';
  if (!creating && !updating && !restoring && !deleting) return json({ error: 'Method not allowed.' }, 405);
  const now = Date.now();
  const minute = Math.floor(now / 60_000);
  const budget = await statement(`INSERT INTO project_write_limits VALUES (?, ?, 1)
    ON CONFLICT(owner_id) DO UPDATE SET requests = CASE WHEN minute = excluded.minute THEN requests + 1 ELSE 1 END,
      minute = excluded.minute WHERE minute != excluded.minute OR requests < 60 RETURNING requests`, owner, minute).first();
  if (!budget) return json({ error: 'Too many saves. Try again in a minute.' }, 429);
  if (deleting) {
    const deleted = await statement('DELETE FROM projects WHERE id = ? AND owner_id = ? RETURNING id', id, owner).first();
    return deleted ? json({ deleted: true }) : json({ error: 'Not found.' }, 404);
  }
  const input = await readInput(request, creating ? createSchema : restoring ? restoreSchema : updateSchema);
  if (!input || (input.draft && !supported.has(input.draft.configuration))) return json({ error: 'Project data is invalid or larger than 32 KiB.' }, 400);
  if (creating) {
    const saved = await statement(`INSERT INTO projects(id, owner_id, title, draft, updated_at)
      SELECT ?, ?, ?, ?, ? WHERE (SELECT count(*) FROM projects WHERE owner_id = ?) < 25 RETURNING ${fields}`,
      crypto.randomUUID(), owner, input.title, JSON.stringify(input.draft), now, owner).first();
    return saved ? json(detail(saved), 201) : json({ error: 'Delete an existing project before saving another.' }, 409);
  }
  const current = await lookup();
  if (!current) return json({ error: 'Not found.' }, 404);
  const snapshot = restoring ? await statement('SELECT title, draft FROM project_versions WHERE project_id = ? AND version = ?', id, input.restoreVersion).first()
    : { title: input.title, draft: JSON.stringify(input.draft) };
  if (!snapshot) return json({ error: 'Revision is no longer available.' }, 404);
  const saved = await statement(`UPDATE projects SET title = ?, draft = ?, updated_at = ?, version = version + 1
    WHERE id = ? AND owner_id = ? AND version = ? RETURNING ${fields}`,
    snapshot.title, snapshot.draft, now, id, owner, input.version).first();
  return saved ? json(detail(saved)) : json({ error: 'Project changed elsewhere. Open the current version before saving again.' }, 409);
}
