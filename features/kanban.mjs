export function register(app,db,kind){
  const tracker=kind==='tracker';
  const table=tracker?'tasks':'goals',done=tracker?'completed':'done',scope=tracker?" AND owner='local'":'';
  db.exec('CREATE TABLE IF NOT EXISTS progress(item PRIMARY KEY REFERENCES '+table+'(id) ON DELETE CASCADE)');
  app.get('/api/features/kanban',(_req,res)=>res.json(db.prepare(`SELECT id,title,CASE WHEN ${done} THEN 'Done'
    WHEN EXISTS(SELECT 1 FROM progress WHERE item=id) THEN 'Doing' ELSE 'Ready' END lane FROM ${table} WHERE 1=1${scope}`).all()));
  app.post('/api/features/kanban',(req,res)=>{
    const {id,lane}=req.body??{};
    if(!['Ready','Doing','Done'].includes(lane)||!(tracker?typeof id==='string':Number.isInteger(id)))return res.status(400).json({error:'Invalid card.'});
    db.exec('BEGIN');
    try{
      if(!db.prepare(`UPDATE ${table} SET ${done}=? WHERE id=?${scope}`).run(Number(lane==='Done'),id).changes){
        db.exec('ROLLBACK');return res.status(404).json({error:'Unknown card.'});
      }
      db.prepare('DELETE FROM progress WHERE item=?').run(id);
      if(lane==='Doing')db.prepare('INSERT INTO progress VALUES(?)').run(id);
      db.exec('COMMIT');
    }catch(error){db.exec('ROLLBACK');throw error;}
    res.json({ok:true});
  });
}
