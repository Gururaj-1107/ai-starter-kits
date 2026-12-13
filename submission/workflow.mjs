export const views={
 challenges:'SELECT id,title,deadline FROM challenges WHERE owner=$1 OR $2=\'participant\'',
 teams:'SELECT t.* FROM teams t JOIN challenges c ON t.challenge=c.id WHERE t.owner=$1 OR c.owner=$1',
 revisions:'SELECT r.* FROM revisions r JOIN teams t ON r.team=t.id JOIN challenges c ON t.challenge=c.id WHERE t.owner=$1 OR c.owner=$1 ORDER BY r.id DESC'
};
export const showcase=`SELECT DISTINCT ON(t.id) t.name,r.title,r.summary FROM teams t JOIN revisions r ON r.team=t.id WHERE t.status='published' ORDER BY t.id,r.id DESC`;
export const actions={
 challenge:['organizer','title deadline',`INSERT INTO challenges(owner,title,deadline) SELECT $1,$2,$3::timestamptz WHERE $3::timestamptz>now() RETURNING id`],
 register:['participant','challenge name',`INSERT INTO teams(owner,challenge,name) SELECT $1,id,$3 FROM challenges WHERE id=$2 AND deadline>now() RETURNING id`],
 revise:['participant','team title summary',`WITH allowed AS (UPDATE teams SET status='submitted' WHERE owner=$1 AND id=$2 AND status IN ('submitted','registered')
   AND challenge IN (SELECT id FROM challenges WHERE deadline>now()) RETURNING id)
   INSERT INTO revisions(team,title,summary) SELECT id,$3,$4 FROM allowed RETURNING id`],
 approve:['organizer','revision',`UPDATE teams t SET status='approved' WHERE status='submitted' AND challenge IN (SELECT id FROM challenges WHERE owner=$1)
   AND $2::integer=(SELECT max(id) FROM revisions WHERE team=t.id) RETURNING id`],
 publish:['organizer','team',`UPDATE teams SET status='published' WHERE id=$2 AND status='approved' AND challenge IN (SELECT id FROM challenges WHERE owner=$1) RETURNING id`]
};
