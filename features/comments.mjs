export async function register(app,db,kind){
  await db.query('CREATE TABLE IF NOT EXISTS discussion(id bigserial PRIMARY KEY,record uuid NOT NULL,author text NOT NULL,body text NOT NULL,created timestamptz DEFAULT now())');
  const visible=kind==='recruitment'?
    "SELECT id,candidate title FROM candidates WHERE $2='recruiter' OR (reviewer=$1 AND $2='reviewer')":
    "SELECT id,subject title FROM tickets WHERE owner=$1 OR (agent=$1 AND $2='agent') OR $2='dispatcher'";
  app.get('/api/features/comments',async(_req,res)=>{
    const {id,role}=res.locals.user;
    const result=await db.query(`WITH allowed AS (${visible})
      SELECT a.id,a.title,coalesce(json_agg(d ORDER BY d.id) FILTER(WHERE d.id IS NOT NULL),'[]') messages
      FROM allowed a LEFT JOIN discussion d ON d.record=a.id GROUP BY a.id,a.title`,[id,role]);
    res.json(result.rows);
  });
  app.post('/api/features/comments',async(req,res)=>{
    const {id,role}=res.locals.user;
    const {record,body}=req.body??{};
    if(typeof record!=='string'||typeof body!=='string'||!body.trim()||body.length>1000)return res.status(400).json({error:'Invalid message.'});
    const result=await db.query(`WITH allowed AS (${visible}) INSERT INTO discussion(record,author,body)
      SELECT id,$1,$4 FROM allowed WHERE id::text=$3`,[id,role,record,body.trim()]);
    if(!result.rowCount)return res.status(404).json({error:'Record unavailable.'});
    res.json({ok:true});
  });
}
