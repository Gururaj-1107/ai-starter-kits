export function register(app,db,kind){
  const query=db.prepare((kind==='practice'?
    'SELECT topic,difficulty,count(*) AS problems FROM problems GROUP BY topic,difficulty ORDER BY problems DESC':
    'SELECT supplier,material,sum(cents) AS spent_cents FROM expenses GROUP BY supplier,material ORDER BY spent_cents DESC')+' LIMIT 51 OFFSET ?');
  app.get('/api/features/distribution',(req,res)=>{
    const page=String(req.query.page??'0');
    if(!/^\d{1,5}$/.test(page))return res.status(400).json({error:'Invalid page.'});
    const rows=query.all(Number(page)*50);
    res.json({title:'Workload distribution',rows:rows.slice(0,50),more:rows.length>50});
  });
}
