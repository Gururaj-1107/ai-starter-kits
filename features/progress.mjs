export function register(app,db,kind){
  const query=db.prepare((kind==='practice'?
    'SELECT topic,count(*) AS total,count(DISTINCT CASE WHEN EXISTS (SELECT 1 FROM attempts WHERE problem=problems.id) THEN id END) AS attempted FROM problems GROUP BY topic':
    'SELECT p.title,count(m.id) AS total,coalesce(sum(m.done),0) AS finished FROM projects p LEFT JOIN milestones m ON p.id=m.project GROUP BY p.id')+' LIMIT 51 OFFSET ?');
  app.get('/api/features/progress',(req,res)=>{
    const page=String(req.query.page??'0');
    if(!/^\d{1,5}$/.test(page))return res.status(400).json({error:'Invalid page.'});
    const rows=query.all(Number(page)*50);
    res.json({title:'Progress dashboard',rows:rows.slice(0,50),more:rows.length>50});
  });
}
