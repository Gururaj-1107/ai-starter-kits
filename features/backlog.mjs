export function register(app,db,kind){
  const query=db.prepare((kind==='practice'?
    'SELECT title,topic FROM problems WHERE NOT EXISTS (SELECT 1 FROM attempts WHERE problem=problems.id)':
    'SELECT title,budget FROM projects WHERE NOT EXISTS (SELECT 1 FROM milestones WHERE project=projects.id)')+' LIMIT 51 OFFSET ?');
  app.get('/api/features/backlog',(req,res)=>{
    const page=String(req.query.page??'0');
    if(!/^\d{1,5}$/.test(page))return res.status(400).json({error:'Invalid page.'});
    const rows=query.all(Number(page)*50);
    res.json({title:'Unstarted work',rows:rows.slice(0,50),more:rows.length>50});
  });
}
