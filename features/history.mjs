export function register(app,db,kind){
  const query=db.prepare((kind==='practice'?
    'SELECT title,result,recorded FROM attempts JOIN problems ON problems.id=problem ORDER BY attempts.id DESC':
    'SELECT title,supplier,material,cents,recorded FROM expenses JOIN projects ON projects.id=project ORDER BY expenses.id DESC')+' LIMIT 51 OFFSET ?');
  app.get('/api/features/history',(req,res)=>{
    const page=String(req.query.page??'0');
    if(!/^\d{1,5}$/.test(page))return res.status(400).json({error:'Invalid page.'});
    const rows=query.all(Number(page)*50);
    res.json({title:'Recent changes',rows:rows.slice(0,50),more:rows.length>50});
  });
}
