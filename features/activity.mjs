import {readFileSync} from 'node:fs';
export function register(app,db,kind){
  const tables=kind==='grant-tracker'?['grants']:['people','teams','goals'];
  db.exec('BEGIN');
  try {
    db.exec(readFileSync(new URL('./activity.sql',import.meta.url),'utf8'));
    for(const table of tables)for(const action of ['INSERT','UPDATE','DELETE']){
      db.exec(`CREATE TRIGGER IF NOT EXISTS activity_${table}_${action} AFTER ${action} ON ${table}
        BEGIN INSERT INTO feature_activity(entity,record_id,action) VALUES('${table}',${action==='DELETE'?'OLD':'NEW'}.id,'${action}'); END;`);
    }
    db.exec('COMMIT');
  } catch(error){db.exec('ROLLBACK');throw error;}
  app.get('/api/features/activity',(_req,res)=>res.json(db.prepare('SELECT * FROM feature_activity ORDER BY id DESC LIMIT 100').all()));
}
