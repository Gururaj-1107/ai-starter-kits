export function register(app,db,kind){
  const source=kind==='study-planner'?"due_on topic,'Assignment' category FROM assignments":'due_on topic,status category FROM grants';
  db.exec('CREATE TABLE IF NOT EXISTS saved_views(name TEXT PRIMARY KEY,term TEXT,sort TEXT)');
  app.get('/api/features/saved-views',(req,res)=>{
    const {q='',sort='title'}=req.query;
    if(typeof q!=='string'||q.length>120||!['title','topic','category'].includes(sort))return res.status(400).json({error:'Invalid filter.'});
    const rows=db.prepare('SELECT id,title,'+source+' ORDER BY '+sort+' COLLATE NOCASE,id').all();
    res.json({rows:rows.filter(r=>[r.title,r.topic,r.category].join(' ').toLowerCase().includes(q.toLowerCase())),
      saved:db.prepare('SELECT * FROM saved_views ORDER BY name').all()});
  });
  app.post('/api/features/saved-views',(req,res)=>{
    const {name,term,sort}=req.body??{};
    if(typeof name!=='string'||!name.trim()||name.length>50||typeof term!=='string'||term.length>120||!['title','topic','category'].includes(sort))
      return res.status(400).json({error:'Check filter settings.'});
    db.prepare('INSERT OR REPLACE INTO saved_views VALUES(?,?,?)').run(name.trim(),term,sort);
    res.json({ok:true});
  });
}
