export function register(app,db,kind){
  const query=db.prepare((kind==='practice'?
    'SELECT title,revision AS due FROM problems WHERE revision IS NOT NULL ORDER BY revision':
    'SELECT p.title AS project,m.title,due FROM milestones m JOIN projects p ON p.id=m.project WHERE done=0 ORDER BY due')+' LIMIT 51 OFFSET ?');
  app.get('/api/features/deadlines',(req,res)=>{
    const page=String(req.query.page??'0');
    if(!/^\d{1,5}$/.test(page))return res.status(400).json({error:'Invalid page.'});
    const rows=query.all(Number(page)*50);
    res.json({title:'Upcoming deadlines',rows:rows.slice(0,50),more:rows.length>50});
  });
}
