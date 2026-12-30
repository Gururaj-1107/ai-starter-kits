export function register(app,db,kind){
  const practice=kind==='practice';
  const choices=practice?['solved','retry']:['complete'];
  const path='/api/features/bulk-status';
  app.get(path,(_req,res)=>{
    const rows=db.prepare(practice?
      'SELECT id,title,revision state FROM problems ORDER BY title':
      "SELECT m.id,p.title||' / '||m.title title,m.due state FROM milestones m JOIN projects p ON m.project=p.id WHERE done=0 ORDER BY due").all();
    res.json({choices,rows});
  });
  app.post(path,(req,res)=>{
    const {ids,status}=req.body??{};
    if(!choices.includes(status)||!Array.isArray(ids)||!ids.length||ids.length>100||
       ids.some(id=>!Number.isSafeInteger(id)||id<=0)||new Set(ids).size!==ids.length)
      return res.status(400).json({error:'Select 1–100 distinct records and a valid status.'});
    db.exec('BEGIN IMMEDIATE');
    try{
      for(const id of ids){
        const change=practice?
          db.prepare("UPDATE problems SET revision=date('now',?) WHERE id=?").run(status==='retry'?'+1 day':'+7 days',id):
          db.prepare('UPDATE milestones SET done=1 WHERE id=? AND done=0').run(id);
        if(!change.changes){
          db.exec('ROLLBACK');
          return res.status(409).json({error:'Selection changed. Refresh and select again.'});
        }
        if(practice)db.prepare('INSERT INTO attempts(problem,result) VALUES(?,?)').run(id,status);
      }
      db.exec('COMMIT');
    }catch(err){db.exec('ROLLBACK');throw err}
    res.json({updated:ids.length});
  });
}
