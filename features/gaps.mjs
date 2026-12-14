export function register(app,db,kind){
  const query=db.prepare((kind==='practice'?
    'SELECT title,topic FROM problems WHERE revision IS NULL ORDER BY topic,title':
    'SELECT title,budget FROM projects WHERE NOT EXISTS (SELECT 1 FROM expenses WHERE project=projects.id) ORDER BY budget DESC')+' LIMIT 51 OFFSET ?');
  app.get('/api/features/gaps',(req,res)=>{
    const page=String(req.query.page??'0');
    if(!/^\d{1,5}$/.test(page))return res.status(400).json({error:'Invalid page.'});
    const rows=query.all(Number(page)*50);
    res.json({title:'Planning gaps',rows:rows.slice(0,50),more:rows.length>50});
  });
}
