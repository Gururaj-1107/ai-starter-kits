export function register(app,db,kind){
  const query=db.prepare((kind==='practice'?
    'SELECT substr(recorded,1,7) AS month,result,count(*) AS attempts FROM attempts GROUP BY month,result ORDER BY month DESC':
    'SELECT substr(recorded,1,7) AS month,sum(cents) AS spent_cents FROM expenses GROUP BY month ORDER BY month DESC')+' LIMIT 51 OFFSET ?');
  app.get('/api/features/trends',(req,res)=>{
    const page=String(req.query.page??'0');
    if(!/^\d{1,5}$/.test(page))return res.status(400).json({error:'Invalid page.'});
    const rows=query.all(Number(page)*50);
    res.json({title:'Monthly trends',rows:rows.slice(0,50),more:rows.length>50});
  });
}
