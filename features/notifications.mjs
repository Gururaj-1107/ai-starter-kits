// The inbox is derived from records visible to the signed-in user on every request.
export async function register(app,db,kind){
 await db.query('CREATE TABLE IF NOT EXISTS read_receipts (recipient text, event text, PRIMARY KEY(recipient,event))');
 const events=kind==='recruitment'?
   "SELECT 'candidate:'||id||':'||stage event,candidate||' / '||stage title FROM candidates WHERE $2='recruiter' OR ($2='reviewer' AND reviewer=$1)":
   "SELECT 'milestone:'||m.id||':'||m.status event,p.title||' / '||m.title||' / '||m.status title FROM projects p JOIN milestones m ON m.project=p.id WHERE ($2='freelancer' AND p.creator=$1) OR ($2='client' AND p.client=$1)";
 app.get('/api/features/notifications',async(_,res)=>{
   const {id,role}=res.locals.user;
   res.json((await db.query('WITH allowed AS ('+events+') SELECT a.*,r.event IS NOT NULL AS read FROM allowed a LEFT JOIN read_receipts r ON r.event=a.event AND recipient=$1 ORDER BY (r.event IS NOT NULL),a.event LIMIT 100',[id,role])).rows);
 });
 app.post('/api/features/notifications',async(req,res)=>{
   const {id,role}=res.locals.user;
   if(typeof req.body?.event!=='string'||req.body.event.length>150)return res.sendStatus(400);
   const result=await db.query('WITH allowed AS ('+events+') INSERT INTO read_receipts SELECT $1,event FROM allowed WHERE event=$3 ON CONFLICT DO NOTHING',[id,role,req.body.event]);
   res.status(result.rowCount?200:404).json({read:!!result.rowCount});
 });
}
