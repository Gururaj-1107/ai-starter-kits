export function register(app,db,kind){
  const query=kind==='study-planner'?
    `SELECT a.title category,CASE WHEN s.completed THEN 'complete' ELSE 'open' END state, sum(s.minutes) total
     FROM sessions s JOIN assignments a ON a.id=s.assignment_id`:
    `SELECT t.name category,CASE WHEN g.done THEN 'complete' ELSE 'open' END state,count(*) total
     FROM goals g JOIN teams t ON t.id=g.team`;
  app.get('/api/features/reporting',(req,res)=>{
    const filter=req.query.state??'all';
    if(!['open','complete','all'].includes(filter))return res.status(400).json({error:'Invalid filter.'});
    const rows=db.prepare(query+' GROUP BY 1,2 ORDER BY 1,2').all().filter(r=>filter==='all'||r.state===filter);
    const unit=kind==='study-planner'?'minutes':'milestones';
    if(req.query.format!=='csv')return res.json({unit,rows});
    const quote=v=>'"'+String(v).replace(/^[\s]*[=+@-]/,"'$&").replaceAll('"','""')+'"';
    res.attachment('summary.csv').send(['category,state,'+unit,...rows.map(r=>[r.category,r.state,r.total].map(quote).join(','))].join('\r\n'));
  });
}
