export function register(app,db,kind){
  const query=db.prepare((kind==='practice'?
    'SELECT title,count(*) AS attempts FROM attempts JOIN problems ON problems.id=problem GROUP BY problem ORDER BY attempts DESC,title':
    'SELECT title,sum(cents)-budget AS over_budget_cents FROM expenses JOIN projects ON projects.id=project GROUP BY project HAVING sum(cents)>budget ORDER BY over_budget_cents DESC')+' LIMIT 51 OFFSET ?');
  app.get('/api/features/priority',(req,res)=>{
    const page=String(req.query.page??'0');
    if(!/^\d{1,5}$/.test(page))return res.status(400).json({error:'Invalid page.'});
    const rows=query.all(Number(page)*50);
    res.json({title:'Priority queue',rows:rows.slice(0,50),more:rows.length>50});
  });
}
