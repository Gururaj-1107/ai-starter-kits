export function register(app,db,kind){
  const source=kind==='practice'?'difficulty category FROM problems':'stage category FROM papers';
  db.exec('CREATE TABLE IF NOT EXISTS filters(name TEXT PRIMARY KEY,term TEXT,sort TEXT)');
  app.get('/api/features/filters',(req,res)=>{
    const {q='',sort='title'}=req.query;
    if(typeof q!=='string'||q.length>120||!['title','topic','category'].includes(sort))return res.status(400).json({error:'Invalid filter.'});
    const rows=db.prepare('SELECT id,title,topic,'+source+' ORDER BY '+sort+' COLLATE NOCASE,id').all();
    res.json({rows:rows.filter(r=>[r.title,r.topic,r.category].join(' ').toLowerCase().includes(q.toLowerCase())),
      saved:db.prepare('SELECT * FROM filters ORDER BY name').all()});
  });
  app.post('/api/features/filters',(req,res)=>{
    const {name,term,sort}=req.body??{};
    if(typeof name!=='string'||!name.trim()||name.length>50||typeof term!=='string'||term.length>120||!['title','topic','category'].includes(sort))
      return res.status(400).json({error:'Check filter settings.'});
    db.prepare('INSERT OR REPLACE INTO filters VALUES(?,?,?)').run(name.trim(),term,sort);
    res.json({ok:true});
  });
}
