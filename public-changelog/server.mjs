import { z } from 'zod';
import { serveLocal } from '../local-workspace/server.mjs';

const fields = {title:z.string().trim().min(1).max(120),notes:z.string().trim().min(1).max(5000)};
const id = z.coerce.number().int();
serveLocal('public-changelog',new URL('./migrations/001-changelog.sql', import.meta.url),(app,db) => {
  const list = 'SELECT id,version,title,notes,published_at AS publishedAt FROM releases';
  app.get('/api/releases',(_req,res) => res.json(db.prepare(list+' ORDER BY id DESC').all()));
  app.get('/api/public/releases',(_req,res) => res.json(db.prepare(list+' WHERE published_at IS NOT NULL ORDER BY published_at DESC,id DESC').all()));
  app.post('/api/releases',(req,res) => {
    const entry = z.strictObject({version:z.string().regex(/^\d{1,5}\.\d{1,5}\.\d{1,5}$/),...fields}).parse(req.body);
    const result = db.prepare('INSERT INTO releases(version,title,notes) VALUES(?,?,?) ON CONFLICT(version) DO NOTHING').run(entry.version,entry.title,entry.notes);
    if (!result.changes) return res.status(409).json({error:'This version already exists.'});
    res.status(201).json({id:result.lastInsertRowid});
  });
  app.patch('/api/releases/:id',(req,res) => {
    const {title,notes} = z.strictObject(fields).parse(req.body);
    const result = db.prepare('UPDATE releases SET title=?,notes=? WHERE id=? AND published_at IS NULL').run(title,notes,id.parse(req.params.id));
    if (!result.changes) return res.status(409).json({error:'Only a draft release can be edited.'});
    res.json({saved:true});
  });
  app.post('/api/releases/:id/publish',(req,res) => {
    const result = db.prepare("UPDATE releases SET published_at=datetime('now') WHERE id=? AND published_at IS NULL").run(id.parse(req.params.id));
    if (!result.changes) return res.status(409).json({error:'Only a draft release can be published.'});
    res.json({published:true});
  });
  app.post('/api/demo',(_req,res) => {
    db.exec(`INSERT OR IGNORE INTO releases(id,version,title,notes) VALUES(-1,'0.1.0','Sample first release','Adds the first public catalog.')`);
    res.json({loaded:true});
  });
}, '30kb');
