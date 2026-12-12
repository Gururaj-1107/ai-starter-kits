import { z } from 'zod';
import { serveLocal } from '../local-workspace/server.mjs';

const servings = z.number().int().min(1).max(1000);
const ingredient = z.strictObject({
  name:z.string().trim().min(1).max(80), unit:z.string().trim().min(1).max(25),
  quantity:z.string().regex(/^\d{1,5}(?:\.\d{1,6})?$/).refine((value) => /[1-9]/.test(value)),
});
const greater = (left, right) => right === 0n ? left : greater(right, left % right);
function scale(quantity, to, from) {
  const [whole, fraction = ''] = quantity.split('.');
  const numerator = BigInt(whole + fraction) * BigInt(to);
  const denominator = 10n ** BigInt(fraction.length) * BigInt(from);
  const divisor = greater(numerator, denominator);
  return denominator === divisor ? String(numerator / divisor) : `${numerator / divisor}/${denominator / divisor}`;
}
serveLocal('recipe-scaling', new URL('./migrations/001-recipes.sql', import.meta.url), (app, db) => {
  app.get('/api/recipes', (_req, res) => res.json(db.prepare('SELECT * FROM recipes ORDER BY id DESC').all()
    .map((item) => ({ ...item, ingredients: JSON.parse(item.ingredients) }))));
  app.post('/api/recipes', (req,res) => {
    const data = z.strictObject({ title:z.string().trim().min(1).max(120), servings, ingredients:z.array(ingredient).min(1).max(30) }).parse(req.body);
    const result = db.prepare('INSERT INTO recipes(title,servings,ingredients) VALUES(?,?,?)')
      .run(data.title, data.servings, JSON.stringify(data.ingredients));
    res.status(201).json({id:result.lastInsertRowid});
  });
  app.get('/api/recipes/:id/scale', (req,res) => {
    const to = z.coerce.number().pipe(servings).parse(req.query.servings);
    const id = z.coerce.number().int().parse(req.params.id);
    const item = db.prepare('SELECT * FROM recipes WHERE id=?').get(id);
    if (!item) return res.status(404).json({ error:'Recipe not found.' });
    res.json({ servings:to, ingredients:JSON.parse(item.ingredients).map(({ quantity, ...rest }) =>
      ({ ...rest, quantity:scale(quantity,to,item.servings) })) });
  });
  app.post('/api/demo', (_req,res) => {
    db.prepare('INSERT OR IGNORE INTO recipes(id,title,servings,ingredients) VALUES(-1,?,?,?)')
      .run('Sample oat bowl', 4, JSON.stringify([{ name:'Oats', unit:'cups', quantity:'2' }]));
    res.json({ loaded:true });
  });
}, '24kb');
