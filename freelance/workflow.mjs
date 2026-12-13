const owned="project IN (SELECT id FROM projects WHERE creator=$1)";
const assigned="project IN (SELECT id FROM projects WHERE client=$1)";
export const views={
 projects:'SELECT id,title FROM projects WHERE creator=$1 OR client=$1',
 milestones:'SELECT * FROM milestones WHERE '+owned+' OR '+assigned+' ORDER BY id',
 balances:`SELECT p.title,coalesce(sum(m.cents) FILTER(WHERE m.status='invoiced'),0) outstanding_cents
 FROM projects p LEFT JOIN milestones m ON m.project=p.id WHERE p.creator=$1 OR p.client=$1 GROUP BY p.id`
};
export const actions={
 project:['freelancer','title client',`INSERT INTO projects(title,creator,client) SELECT $2,$1,user_id FROM staff_roles WHERE user_id=$3 AND role='client' RETURNING id`],
 milestone:['freelancer','project title cents',`INSERT INTO milestones(project,title,cents) SELECT id,$3,$4 FROM projects WHERE id=$2 AND creator=$1 RETURNING id`],
 submit:['freelancer','milestone deliverable',"UPDATE milestones SET deliverable=$3,status='submitted' WHERE id=$2 AND status='planned' AND "+owned+' RETURNING id'],
 approve:['client','milestone',"UPDATE milestones SET status='approved' WHERE id=$2 AND status='submitted' AND "+assigned+' RETURNING id'],
 invoice:['freelancer','milestone',"UPDATE milestones SET status='invoiced',invoice_date=current_date WHERE id=$2 AND status='approved' AND "+owned+' RETURNING id'],
 settle:['freelancer','milestone',"UPDATE milestones SET status='paid' WHERE id=$2 AND status='invoiced' AND "+owned+' RETURNING id']
};
