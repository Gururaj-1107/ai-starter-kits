export function recordSchema(models,pg=false){
 return models.map(m=>{
  const table='custom_'+m.id;
  const fields=['id '+(pg?'SERIAL':'INTEGER')+' PRIMARY KEY','owner TEXT NOT NULL','payload TEXT NOT NULL','example INTEGER',
   'parent_id INTEGER'+(m.parent?' REFERENCES custom_'+m.parent+'(id) ON DELETE RESTRICT':''),
   ...(m.peer?['peer_id INTEGER NOT NULL REFERENCES custom_'+m.peer+'(id) ON DELETE RESTRICT','UNIQUE(owner,parent_id,peer_id)']:[]),
   'UNIQUE(owner,example)'];
  const statements=['CREATE TABLE IF NOT EXISTS '+table+' (\n  '+fields.join(',\n  ')+'\n);'];
  for(const f of m.fields.filter(f=>f.indexed||f.unique)){
    const expr=pg?"((payload::jsonb)->>'"+f.id+"')":"json_extract(payload, '$."+f.id+"')";
    // IDs may themselves contain double underscores or end in "_unique".
    const index='idx_'+(f.unique?'u':'i')+'_'+m.id.length+'_'+m.id+'_'+f.id;
    statements.push('CREATE '+(f.unique?'UNIQUE ':'')+'INDEX IF NOT EXISTS '+index+' ON '+table+' (owner,'+expr+');');
  }
  return statements.join('\n');
 }).join('\n');
}
