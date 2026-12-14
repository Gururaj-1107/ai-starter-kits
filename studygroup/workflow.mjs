export const views={
  "circles": "SELECT c.id,c.title,CASE WHEN owner=$1 THEN 'hosting' WHEN p.student IS NULL THEN 'open' ELSE 'joined' END status FROM circles c LEFT JOIN participants p ON p.circle=c.id AND p.student=$1 WHERE c.owner=$1 OR $2='student' ORDER BY c.id",
  "meetings": "SELECT m.id,c.title AS subject,m.title,m.slot FROM meetings m JOIN circles c ON c.id=m.circle WHERE c.owner=$1 OR EXISTS(SELECT 1 FROM participants WHERE circle=c.id AND student=$1) ORDER BY slot",
  "resources": "SELECT r.id,c.title AS subject,r.title,r.reference FROM resources r JOIN circles c ON c.id=r.circle WHERE c.owner=$1 OR EXISTS(SELECT 1 FROM participants WHERE circle=c.id AND student=$1) ORDER BY r.id DESC"
};
export const actions={
  "circle": [
    "tutor",
    "title",
    "INSERT INTO circles(owner,title) VALUES($1,$2) RETURNING id"
  ],
  "join": [
    "student",
    "circle",
    "INSERT INTO participants(student,circle) SELECT $1,id FROM circles WHERE id=$2 RETURNING circle AS id"
  ],
  "schedule": [
    "tutor",
    "circle title slot",
    "INSERT INTO meetings(circle,title,slot) SELECT id,$3,$4::timestamp FROM circles WHERE owner=$1 AND id=$2 RETURNING id"
  ],
  "share": [
    "student",
    "circle title reference",
    "INSERT INTO resources(author,circle,title,reference) SELECT student,circle,$3,$4 FROM participants WHERE student=$1 AND circle=$2 RETURNING id"
  ]
};
