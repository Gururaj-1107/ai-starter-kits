import {reviewChanges} from '../community/review21.mjs';
import {z} from 'zod';
import { inspectCommunityPackage } from '../community/package.mjs';
import {
  archiveBytes, compareVersions, communityCategories, decisionSchema, idPattern,
  screenshotBytes, screenshotType, sha256Pattern, submissionSchema, listingSchema,
} from '../community/contract.mjs';
import { qualityReport, qualityScore } from '../community/quality.mjs';
import { json } from './projects.mjs';

const prefix = '/api/v1/community';
const day = 86_400_000;
const rankVersion = (version) => version.split('.').map((part) => part.padStart(6, '0')).join('.');
const retainedBytes = 5 * 1024 * 1024 * 1024;
const pageSize = 24;
const currentlyPublic = "l.unlisted=0 AND l.published_id=s.id AND s.status='published'";
const templateFields = `s.id, s.listing_id AS listingId, l.slug, l.author,
  s.version, s.title, s.description, s.category, s.demo_url AS demoUrl, s.source_url AS sourceUrl,
  s.stack, s.guide, s.screenshot_count AS screenshotCount, s.quality_record AS qualityRecord`;
const publicFields = `${templateFields}, c.id AS creatorId, c.name AS creatorName`;
const projectFields = `${templateFields}, CASE WHEN s.rejected_at IS NOT NULL THEN 'rejected' ELSE s.status END AS status, s.updated_at AS updatedAt, s.review_note AS reviewNote,s.created_at AS createdAt,s.review_round AS round,s.issues, l.unlisted,
  (${currentlyPublic}) AS isPublic`;
const joined = 'FROM community_submissions s JOIN community_listings l ON l.id = s.listing_id';
const withCreator = `${joined} JOIN community_creators c ON c.owner_id = l.owner_id`;
const publicPath = /^\/templates(?:\/([^/]+)(?:\/([^/]+)(?:\/(archive|1|2|3))?)?)?$/;
const releasePath = /^\/releases\/([^/]+)$/;
const creatorPath = /^\/creators\/([^/]+)$/;
const creatorIdPattern = /^[a-f0-9]{32}$/;
const submissionPath = /^\/submissions(?:\/([^/]+)(?:\/(submit|withdraw|revise|review|archive|1|2|3))?)?$/;

class CommunityError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, message) => { throw new CommunityError(status, message); };
const missing = () => fail(404, 'Template or submission not found.');
const conflict = () => fail(409, 'This submission changed. Refresh and try again.');

export function communityAvailable(env) {
  return env.COMMUNITY_ENABLED === 'true' && Boolean(env.DB && env.COMMUNITY_FILES);
}

export function communityPublic(request, path) {
  return request.method === 'GET' && (path === '/status' || publicPath.test(path) || releasePath.test(path) || creatorPath.test(path));
}

async function readBytes(request, limit) {
  if (!request.body) fail(400, 'Include a request body.');
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      fail(413, 'The upload exceeds its size limit.');
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return bytes;
}

async function readJson(request, schema, invalidMessage = 'Check the required fields, manifest, and HTTPS links.') {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') fail(415, 'Send JSON.');
  const bytes = await readBytes(request, 16 * 1024);
  let value;
  try { value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); }
  catch { fail(400, 'Send valid JSON.'); }
  const result = schema.safeParse(value);
  if (!result.success) fail(400, invalidMessage);
  return result.data;
}

function publicDetail(row) {
  const { id, listingId, title, description, category, author, version, demoUrl, sourceUrl,
    screenshotCount, creatorId, creatorName } = row;
  const base = `${prefix}/templates/${listingId}/${id}`;
  return {
    id: listingId, title, description, category, author, version, demoUrl, sourceUrl, license: 'MIT', guide:JSON.parse(row.guide), stack:JSON.parse(row.stack),
    creator: { id: creatorId, name: creatorName },
    quality: qualityScore(JSON.parse(row.qualityRecord)),
    archiveUrl: `${base}/archive`,
    screenshots: Array.from({ length: screenshotCount }, (_, index) => `${base}/${index + 1}`),
  };
}

function submissionDetail({ qualityRecord, ...row }, presentQuality = qualityScore) {
  return { ...row,issues:JSON.parse(row.issues), guide:JSON.parse(row.guide), stack:JSON.parse(row.stack), isPublic: Boolean(row.isPublic), quality: presentQuality(JSON.parse(qualityRecord)) };
}

function attachments(bucket, sql) {
  return async function serve(row, slot, isPublic) {
    const asset = await sql('SELECT object_key,content_type,size FROM community_assets WHERE submission_id=? AND slot=?',
      row.id, slot).first();
    if (!asset) missing();
    const object = await bucket.get(asset.object_key);
    if (!object) missing();
    return new Response(object.body, { headers: {
      'Content-Type': asset.content_type,
      'Content-Length': String(asset.size),
      'Content-Disposition': slot === 'archive' ? `attachment; filename="${row.slug}-${row.version}.zip"` : 'inline',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': isPublic ? 'no-store' : 'private, no-store',
    } });
  };
}

function pageOffset(url) {
  const offset = Number(url.searchParams.get('offset') ?? 0);
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 500) fail(400, 'Invalid page.');
  return offset;
}

function templatePage(rows, offset) {
  return {
    templates: rows.slice(0, pageSize).map(publicDetail),
    nextOffset: rows.length > pageSize ? offset + pageSize : null,
  };
}

async function browse(sql, url) {
  const search = (url.searchParams.get('q') ?? '').trim().toLowerCase().slice(0, 100);
  const stack = url.searchParams.get('stack') ?? '';
  const category = url.searchParams.get('category') ?? '';
  if (category && !communityCategories.includes(category)) fail(400, 'Choose a listed category.');
  const offset = pageOffset(url);
  const { results } = await sql(`SELECT ${publicFields} ${withCreator}
    WHERE ${currentlyPublic} AND (?='' OR s.category=?)
      AND (?='' OR EXISTS(SELECT 1 FROM json_each(s.stack) WHERE value=?))
      AND instr(lower(s.title || ' ' || s.description || ' ' || s.stack || ' ' || l.author || ' ' || c.name),?)>0
    ORDER BY s.updated_at DESC, s.id LIMIT ? OFFSET ?`, category, category, stack, stack, search, pageSize + 1, offset).all();
  return json(templatePage(results, offset));
}

async function creatorPortfolio(sql, url, id) {
  if (!creatorIdPattern.test(id)) missing();
  const offset = pageOffset(url);
  const { results } = await sql(`WITH portfolio AS (
      SELECT ${publicFields}, s.updated_at AS updatedAt ${withCreator}
      WHERE c.id=? AND ${currentlyPublic}
    ), creator AS (
      SELECT creatorId, creatorName FROM portfolio LIMIT 1
    ), page AS (
      SELECT * FROM portfolio ORDER BY updatedAt DESC, id LIMIT ? OFFSET ?
    )
    SELECT creator.creatorId AS portfolioId, creator.creatorName AS portfolioName, page.*
    FROM creator LEFT JOIN page ON 1=1 ORDER BY page.updatedAt DESC, page.id`, id, pageSize + 1, offset).all();
  if (!results.length) missing();
  const { portfolioId, portfolioName } = results[0];
  return json({ creator: { id: portfolioId, name: portfolioName }, ...templatePage(results.filter(({ id }) => id !== null), offset) });
}

async function createDraft(sql, request, user) {
  const input = await readJson(request, submissionSchema);
  const { manifest, title, description, category, demoUrl, sourceUrl, screenshotCount } = input;
  const listing = await sql(`INSERT INTO community_listings(id,owner_id,slug,author) VALUES(?,?,?,?)
    ON CONFLICT(owner_id,slug) DO UPDATE SET slug=excluded.slug RETURNING id`,
    crypto.randomUUID(), user.id, manifest.slug, (user.name?.trim() || 'Community creator').slice(0, 100)).first();
  const versions = await sql(`SELECT version FROM community_submissions WHERE listing_id=? AND status='published'`, listing.id).all();
  if (versions.results.some(({ version }) => compareVersions(manifest.version, version) <= 0)) {
    fail(409, 'Choose a version newer than the published release.');
  }
  const id = crypto.randomUUID();
  const now = Date.now();
  const versionRank = rankVersion(manifest.version);
  const draft = await sql(`INSERT INTO community_submissions(id,listing_id,version,version_rank,title,description,category,demo_url,source_url,
      stack,guide,screenshot_count,status,created_at,updated_at)
    SELECT ?,?,?,?,?,?,?,?,?,?,?,?,'draft',?,?
    WHERE NOT EXISTS(SELECT 1 FROM community_submissions WHERE listing_id=? AND status IN ('draft','pending'))
      AND NOT EXISTS(SELECT 1 FROM community_submissions WHERE listing_id=? AND status='published' AND version_rank>=?)
      AND (SELECT COUNT(*) FROM community_submissions s JOIN community_listings l ON l.id=s.listing_id
        WHERE l.owner_id=? AND s.status IN ('draft','pending'))<3
      AND (SELECT COUNT(*) FROM community_submissions WHERE status IN ('draft','pending','published'))<200
    RETURNING id`, id, listing.id, manifest.version, versionRank, title, description, category, demoUrl ?? null, sourceUrl ?? null,
  JSON.stringify(input.stack), JSON.stringify(input.guide ?? null), screenshotCount, now, now, listing.id, listing.id, versionRank, user.id).first();
  if (!draft) fail(409, 'Finish or withdraw an open submission before starting another. The pilot also limits total submissions.');
  return json(draft, 201);
}

async function saveAsset(sql, bucket, request, row, slot) {
  if (row.status !== 'draft') conflict();
  if (slot !== 'archive' && Number(slot) > row.screenshotCount) missing();
  const limit = slot === 'archive' ? archiveBytes : screenshotBytes;
  const size = Number(request.headers.get('x-upload-length'));
  const hash = request.headers.get('x-upload-sha256') ?? '';
  if (!Number.isSafeInteger(size) || size < 1 || size > limit) fail(413, 'The upload exceeds its size limit.');
  if (!sha256Pattern.test(hash) || !request.body) fail(400, 'The upload needs a SHA-256 checksum.');
  const existing = await sql('SELECT sha256,size,object_key FROM community_assets WHERE submission_id=? AND slot=?', row.id, slot).first();
  if (existing) {
    if (existing.sha256 === hash && existing.size === size) return json({ slot, sha256: hash });
    if (request.headers.get('If-Match') !== '"'+existing.sha256+'"') {
      fail(409, 'This draft changed. Reopen it before replacing a file.');
    }
  }
  const key = `community/${row.id}/${crypto.randomUUID()}`;
  let contentType = 'application/zip';
  try {
    if (slot === 'archive') {
      if (request.headers.get('content-type') !== contentType) fail(415, 'Upload a ZIP file.');
      const bytes=await readBytes(request,archiveBytes);
      if(bytes.length!==size)fail(400,'Archive length changed.');
      const manifest=inspectCommunityPackage(bytes);
      if(manifest.slug!==row.slug || manifest.version!==row.version)fail(400,'Archive version or slug differs from the draft.');
      await bucket.put(key,bytes,{sha256:hash});
    } else {
      const bytes = await readBytes(request, screenshotBytes);
      contentType = screenshotType(bytes);
      if (!contentType) fail(415, 'Upload PNG, JPEG, or WebP screenshots.');
      if (bytes.length !== size) fail(400, 'The screenshot length changed during upload.');
      await bucket.put(key, bytes, { sha256: hash });
    }
  } catch (error) {
    await bucket.delete(key);
    if (error instanceof CommunityError) throw error;
    fail(400, 'The upload failed its length or checksum check.');
  }
  try {
    const added = await sql(`INSERT INTO community_assets(submission_id,slot,object_key,content_type,size,sha256)
      SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM community_submissions WHERE id=? AND status='draft')
        AND (SELECT COALESCE(SUM(size),0) FROM community_assets)+?<=?
      ON CONFLICT(submission_id,slot) DO UPDATE SET object_key=excluded.object_key,
        content_type=excluded.content_type,size=excluded.size,sha256=excluded.sha256
        WHERE community_assets.object_key=? RETURNING slot`,
    row.id, slot, key, contentType, size, hash, row.id, size - (existing?.size ?? 0),
    retainedBytes, existing?.object_key ?? null).first();
    if (!added) fail(409, 'The upload could not be attached. Refresh the draft or retry when storage is available.');
  } catch (error) {
    await bucket.delete(key);
    throw error;
  }
  // The previous object stays available until the replacement wins the conditional write.
  if (existing) await bucket.delete(existing.object_key);
  return json({ slot, sha256: hash }, 201);
}

export async function handleCommunity(request, env, user, signIn) {
  const url = new URL(request.url);
  const path = url.pathname.slice(prefix.length);
  const { method } = request;
  const enabled = communityAvailable(env);
  if (path === '/status' && method === 'GET') return json({ enabled });
  if (!enabled) return json({ error: 'Community templates are unavailable here.' }, 503);
  const sql = (query, ...params) => env.DB.prepare(query).bind(...params);
  const isReviewer = Boolean(user && (env.COMMUNITY_REVIEWER_IDS ?? '').split(',').map((id) => id.trim()).includes(user.id));
  const sendAsset = attachments(env.COMMUNITY_FILES, sql);
  try {
    const release=method==='GET' && releasePath.exec(path);
    if(release){
      if(!idPattern.test(release[1]))missing();
      const {results}=await sql(`SELECT s.id AS revision, s.version, s.updated_at AS reviewedAt, s.stack,
        a.sha256,(l.published_id=s.id) AS current,r.environment,r.outcome,r.tested_at AS testedAt
        ${joined} JOIN community_assets a ON a.submission_id=s.id AND a.slot='archive'
        LEFT JOIN community_retests r ON r.submission_id=s.id AND r.digest=a.sha256
        WHERE l.id=? AND l.unlisted=0 AND s.status='published'
        ORDER BY s.version_rank DESC LIMIT 200`,release[1]).all();
      if(!results.length)missing();
      return json({releases:results.map(row=>({...row,stack:JSON.parse(row.stack),current:Boolean(row.current)}))});
    }
    const creatorMatch = method === 'GET' && creatorPath.exec(path);
    if (creatorMatch) return await creatorPortfolio(sql, url, creatorMatch[1]);
    const publicMatch = method === 'GET' && publicPath.exec(path);
    if (publicMatch) {
      const [, id, revision, slot] = publicMatch;
      if (!id) return await browse(sql, url);
      if (!idPattern.test(id) || (revision && !idPattern.test(revision))) missing();
      const row = await sql(`SELECT ${publicFields}, s.updated_at AS reviewedAt, a.sha256 ${withCreator}
        JOIN community_assets a ON a.submission_id=s.id AND a.slot='archive'
        WHERE l.id=? AND l.unlisted=0 AND s.status='published' AND s.id=COALESCE(?,l.published_id)`, id, revision ?? null).first();
      if (!row) missing();
      if (slot) return await sendAsset(row, slot, true);
      return json({ template: { ...publicDetail(row), revision:row.id, reviewedAt:row.reviewedAt, sha256: row.sha256, quality: qualityReport(JSON.parse(row.qualityRecord)) } });
    }
    if (path === '/session' && method === 'GET') return json({ signedIn: Boolean(user), reviewer: isReviewer, ...signIn });
    if (!user) fail(401, 'Sign in to continue.');
    if (method !== 'GET') {
      if (request.headers.get('origin') !== url.origin) fail(403, 'Request origin is not allowed.');
      const minute = Math.floor(Date.now() / 60_000);
      const budget = await sql(`INSERT INTO community_write_limits VALUES(?,?,1)
        ON CONFLICT(owner_id) DO UPDATE SET requests=CASE WHEN minute=excluded.minute THEN requests+1 ELSE 1 END,
          minute=excluded.minute WHERE minute!=excluded.minute OR requests<20 RETURNING requests`, user.id, minute).first();
      if (!budget) fail(429, 'Too many requests. Wait a minute and retry.');
    }
    const retest=/^\/retests\/([^/]+)$/.exec(path);
    if(retest && method==='POST'){
      if(!isReviewer)fail(403,'Admin access is required.');
      if(!idPattern.test(retest[1]))missing();
      const value=await readJson(request,z.strictObject({
        sha256:z.string().regex(sha256Pattern),environment:z.enum(['Windows','Linux','macOS']),
        outcome:z.enum(['passed','failed'])
      }),'Select a system and provide the SHA-256 of the tested archive.');
      const result=await sql(`INSERT INTO community_retests(submission_id,digest,environment,outcome,reviewer_id,tested_at)
        SELECT s.id,a.sha256,?,?,?,? ${joined}
        JOIN community_assets a ON a.submission_id=s.id AND a.slot='archive'
        WHERE s.id=? AND l.unlisted=0 AND s.status='published' AND a.sha256=? AND l.owner_id<>?
        ON CONFLICT(submission_id) DO UPDATE SET digest=excluded.digest,environment=excluded.environment,
         outcome=excluded.outcome,reviewer_id=excluded.reviewer_id,tested_at=excluded.tested_at RETURNING tested_at`,
        value.environment,value.outcome,user.id,Date.now(),retest[1],value.sha256,user.id).first();
      if(!result)conflict();
      return json({recorded:true});
    }
    if(path==='/contributor-summary'&&method==='GET'){
      const offset=pageOffset(url);
      const {results}=await sql(`SELECT s.id,s.title,s.version,s.stack,s.updated_at AS updatedAt,
        CASE WHEN s.rejected_at IS NOT NULL THEN 'rejected' ELSE s.status END AS status,
        (${currentlyPublic}) AS current, t.outcome, t.tested_at AS testedAt,
        (SELECT COUNT(*) FROM community_reports r WHERE r.submission_id=s.id AND r.resolved_at IS NULL) AS unresolved
        ${joined}
        LEFT JOIN community_assets a ON a.submission_id=s.id AND a.slot='archive'
        LEFT JOIN community_retests t ON t.submission_id=s.id AND t.digest=a.sha256
        WHERE l.owner_id=? ORDER BY s.updated_at DESC,s.id LIMIT 13 OFFSET ?`,user.id,offset).all();
      return json({items:results.slice(0,12).map(row=>({...row,stack:JSON.parse(row.stack),
        current:Boolean(row.current),needsRetest:row.status==='published'&&row.outcome!=='passed'})),
        next:results.length>12&&offset+12<=500?offset+12:null});
    }
    if (path === '/reports' && method === 'POST') {
      const data=await readJson(request,z.strictObject({
        revision:z.string().regex(idPattern),category:z.enum(['setup','workflow','documentation','other']),
        note:z.string().trim().min(5).max(500)
      }),'Check the report category and length.');
      const result=await sql(`INSERT INTO community_reports(id,submission_id,reporter,category,note,created_at)
        SELECT ?,s.id,?,?,?,? ${joined} WHERE s.id=? AND ${currentlyPublic}
        ON CONFLICT(submission_id,reporter) DO NOTHING RETURNING id`,
        crypto.randomUUID(),user.id,data.category,data.note,Date.now(),data.revision).first();
      if(!result)fail(409,'Already reported or a newer version is available.');
      return json({submitted:true},201);
    }
    if(path==='/reports' && method==='GET'){
      const {results}=await sql(`SELECT r.id,r.category,r.note,r.created_at AS createdAt,
        r.resolved_at AS resolvedAt,s.title,s.version FROM community_reports r
        JOIN community_submissions s ON s.id=r.submission_id JOIN community_listings l ON s.listing_id=l.id
        WHERE ?=1 OR l.owner_id=? ORDER BY r.resolved_at IS NULL DESC,r.created_at DESC LIMIT 100`,
        Number(isReviewer),user.id).all();
      return json({reports:results});
    }
    const resolution=/^\/reports\/([^/]+)\/resolve$/.exec(path);
    if(resolution && method==='POST'){
      if(!isReviewer)fail(403,'Admin access is required.');
      const result=await sql('UPDATE community_reports SET resolved_at=?,resolved_by=? WHERE id=? AND resolved_at IS NULL RETURNING id',
        Date.now(),user.id,resolution[1]).first();
      if(!result)conflict();
      return json({resolved:true});
    }
    async function notifications(queue){
      const {results}=await sql(`SELECT e.id,e.outcome,e.round,e.occurred,s.title,s.version
        FROM community_events e JOIN community_submissions s ON e.submission_id=s.id
        JOIN community_listings l ON s.listing_id=l.id
        WHERE ${queue?"e.outcome='pending' AND l.owner_id<>?":"l.owner_id=? AND e.outcome IN ('changes_requested','published','rejected','withdrawn')"}
        ORDER BY e.id DESC LIMIT 20`, user.id).all();
      return results;
    }
    if (path === '/queue' && method === 'GET') {
      if (!isReviewer) fail(403, 'Admin access is required.');
      const { results } = await sql(`SELECT ${projectFields} ${joined}
        WHERE s.status='pending' OR (s.id=l.published_id AND l.unlisted=0)
        ORDER BY s.status='pending' DESC, s.updated_at DESC LIMIT 200`).all();
      return json({ submissions: results.map((row) => submissionDetail(row)),notifications:await notifications(path==='/queue') });
    }
    const unlist = /^\/listings\/([^/]+)\/unlist$/.exec(path);
    if (unlist && method === 'POST') {
      if (!isReviewer) fail(403, 'Admin access is required.');
      if (!idPattern.test(unlist[1])) missing();
      const row = await sql('UPDATE community_listings SET unlisted=1 WHERE id=? AND published_id IS NOT NULL RETURNING id', unlist[1]).first();
      if (!row) missing();
      return json({ unlisted: true });
    }
    const match = submissionPath.exec(path);
    if (!match) missing();
    const [, id, action] = match;
    if (!id && method === 'POST') return await createDraft(sql, request, user);
    if (!id && method === 'GET') {
      const { results } = await sql(`SELECT ${projectFields} ${joined}
        WHERE l.owner_id=? ORDER BY s.created_at DESC LIMIT 100`, user.id).all();
      return json({ submissions: results.map((row) => submissionDetail(row)),notifications:await notifications(path==='/queue') });
    }
    if (!idPattern.test(id)) missing();
    const row = await sql(`SELECT ${projectFields},l.owner_id AS ownerId ${joined} WHERE s.id=?`, id).first();
    if (!row || (row.ownerId !== user.id && !isReviewer)) missing();
    if (!action && method === 'GET') {
      const { ownerId, ...submission } = row;
      const { results } = await sql('SELECT slot, size, sha256 FROM community_assets WHERE submission_id=? ORDER BY slot', id).all();
      const {results:history}=await sql('SELECT outcome,note,created_at AS time FROM community_reviews WHERE submission_id=? ORDER BY id DESC LIMIT 20',id).all();
      const {results:events}=await sql('SELECT round,outcome,issues,digest,occurred FROM community_events WHERE submission_id=? ORDER BY id DESC LIMIT 30',id).all();
      return json({ submission: submissionDetail(submission, qualityReport), assets: results, history, events:events.map(e=>({...e,issues:JSON.parse(e.issues)})) });
    }
    if(action==='revise' && method==='POST' && row.ownerId===user.id){
      const updated=await sql(`UPDATE community_submissions SET status='draft',updated_at=?
        WHERE id=? AND status='changes_requested'
        AND (SELECT count(*) FROM community_submissions s JOIN community_listings l ON l.id=s.listing_id
          WHERE l.owner_id=? AND s.status IN ('draft','pending'))<3
        AND (SELECT count(*) FROM community_submissions WHERE status IN ('draft','pending','published'))<200
        AND NOT EXISTS(SELECT 1 FROM community_submissions WHERE listing_id=? AND status IN ('draft','pending'))
        AND NOT EXISTS(SELECT 1 FROM community_submissions WHERE listing_id=? AND status='published' AND version_rank>=?)
        RETURNING id`, Date.now(),id,user.id,row.listingId,row.listingId,rankVersion(row.version)).first();
      if(!updated)fail(409,'Another revision is active or this version has already shipped.');
      return json(updated);
    }
    if (['archive','1','2','3'].includes(action)) {
      if (method === 'GET') return await sendAsset(row, action, false);
      if (method === 'PUT' && row.ownerId === user.id) return await saveAsset(sql, env.COMMUNITY_FILES, request, row, action);
    }
    if (action === 'review' && method === 'POST') {
      if (!isReviewer || row.ownerId === user.id) fail(403, 'A different admin must review this submission.');
      const decision = await readJson(request, decisionSchema, 'Check the review decision, ZIP checksum, and all quality ratings and evidence notes.');
      const now = Date.now();
      const qualityRecord = decision.quality
        ? JSON.stringify({ ...decision.quality, reviewedOn: new Date(now).toISOString().slice(0, 10) })
        : null;
      if (decision.decision === 'score_published') {
        const updated = await sql(`UPDATE community_submissions SET quality_record=?
          WHERE id=? AND status='published' AND quality_record IS NULL
            AND EXISTS(SELECT 1 FROM community_listings WHERE published_id=? AND unlisted=0)
            AND EXISTS(SELECT 1 FROM community_assets WHERE submission_id=? AND slot='archive' AND sha256=?)
          RETURNING status`, qualityRecord, id, id, id, decision.sha256).first();
        if (!updated) conflict();
        return json(updated);
      }
      if(row.status!=='pending'||decision.round!==row.round)conflict();
      const archive=await sql("SELECT sha256 FROM community_assets WHERE submission_id=? AND slot='archive'",id).first();
      if(archive?.sha256!==decision.sha256)conflict();
      if(decision.decision==='reject'){
        const closed=await sql(`UPDATE community_submissions SET status='withdrawn',rejected_at=?,updated_at=?,reviewed_by=?,review_note=?
          WHERE id=? AND status='pending' AND review_round=? RETURNING id`,now,now,user.id,decision.note,id,row.round).first();
        if(!closed)conflict();
        return json({status:'rejected'});
      }
      let issues=reviewChanges(JSON.parse(row.issues),decision);
      if(!issues)fail(409,'Check the responses and confirm each blocking fix.');
      if(decision.decision==='request_changes'){
        issues=issues.filter(i=>!i.resolved).map(i=>({...i,reply:''}));
        for(const issue of decision.issues??[])issues.push({...issue,id:crypto.randomUUID(),resolved:false,reply:''});
        if(issues.length>10)fail(400,'Keep at most ten open issues per review.');
      }
      const next = decision.decision === 'approve' ? 'published' : 'changes_requested';
      const updated = await sql(`UPDATE community_submissions SET status=?,updated_at=?,reviewed_by=?,review_note=?,quality_record=?,issues=?
        WHERE id=? AND review_round=? AND status='pending' AND (? IS NULL OR EXISTS(
          SELECT 1 FROM community_assets WHERE submission_id=? AND slot='archive' AND sha256=?))
        RETURNING status`, next, now, user.id, decision.note ?? null, qualityRecord,JSON.stringify(issues),
        id,row.round, decision.sha256 ?? null, id, decision.sha256 ?? null).first();
      if (!updated) conflict();
      return json(updated);
    }
    if (row.ownerId !== user.id) fail(403, 'Only the creator can change this submission.');
    if (action === 'submit' && method === 'POST') {
      const edits = request.headers.has('content-type')
        ? await readJson(request, listingSchema.required({guide:true}).extend({
          replies:z.record(z.string().uuid(),z.string().trim().min(1).max(500)).optional(),
          round:z.number().int().optional(),digest:z.string().regex(sha256Pattern).optional()}))
        : null;
      const listing = edits ?? submissionDetail(row);
      const issues=JSON.parse(row.issues);
      if(edits?.round!==undefined&&edits.round!==row.round)conflict();
      if(issues.length){
        if(edits?.round!==row.round||!edits.digest)conflict();
        for(const item of issues){
          item.reply=edits.replies?.[item.id];
          if(!item.reply)fail(400,'Reply to each review issue before resubmitting.');
        }
      }
      const updated = await sql(`UPDATE community_submissions SET status='pending',updated_at=?,review_round=review_round+1,issues=?,
        title=?,description=?,category=?,source_url=?,demo_url=?,stack=?,guide=?
        WHERE id=? AND status='draft' AND updated_at=? AND review_round=?
          AND (SELECT COUNT(*) FROM community_assets WHERE submission_id=?)=screenshot_count+1
          AND (? IS NULL OR EXISTS(SELECT 1 FROM community_assets WHERE submission_id=? AND slot='archive' AND sha256=?))
        RETURNING status`, Date.now(),JSON.stringify(issues), listing.title, listing.description, listing.category,
        listing.sourceUrl ?? null, listing.demoUrl ?? null, JSON.stringify(listing.stack),
        JSON.stringify(listing.guide), id, row.updatedAt, row.round,id,edits?.digest??null,id,edits?.digest??null).first();
      if (!updated) fail(409, 'Upload the ZIP and every screenshot before submitting.');
      return json(updated);
    }
    if (action === 'withdraw' && method === 'POST') {
      const updated = await sql(`UPDATE community_submissions SET status='withdrawn',updated_at=?
        WHERE id=? AND status IN ('draft','pending','changes_requested') RETURNING status`, Date.now(), id).first();
      if (!updated) conflict();
      return json(updated);
    }
    return json({ error: 'Method not allowed.' }, 405);
  } catch (error) {
    if (error instanceof CommunityError) return json({ error: error.message }, error.status);
    throw error;
  }
}

export async function cleanCommunity(env, now = Date.now()) {
  if (!communityAvailable(env)) return;
  await env.DB.prepare(`UPDATE community_submissions SET status='withdrawn',updated_at=?
    WHERE (status='draft' AND updated_at<?) OR (status='changes_requested' AND updated_at<?)`).bind(now, now - 7 * day, now - 30 * day).run();
  const { results } = await env.DB.prepare(`SELECT a.object_key AS objectKey
    FROM community_assets a JOIN community_submissions s ON s.id=a.submission_id
    WHERE s.status='withdrawn' LIMIT 100`).all();
  if (!results.length) return;
  const keys = results.map(({ objectKey }) => objectKey);
  await env.COMMUNITY_FILES.delete(keys);
  await env.DB.prepare(`DELETE FROM community_assets WHERE object_key IN (${keys.map(() => '?').join(',')})`).bind(...keys).run();
}
