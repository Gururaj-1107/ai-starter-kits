export const views={
  drives:"SELECT id,title,minimum FROM drives WHERE $2='student' OR employer=$1 ORDER BY id",
  profile:'SELECT name,gpa FROM students WHERE owner=$1',
  applications:`SELECT a.id,d.title,s.name,s.gpa,a.status FROM applications a JOIN drives d ON d.id=a.drive JOIN students s ON s.owner=a.student
    WHERE ($2='student' AND a.student=$1) OR ($2='employer' AND d.employer=$1)`
};
export const actions={
 profile:['student','name gpa',`INSERT INTO students VALUES($1,$2,$3)
   ON CONFLICT(owner) DO UPDATE SET name=$2,gpa=$3 WHERE NOT EXISTS(SELECT 1 FROM applications WHERE student=$1) RETURNING name`],
 drive:['employer','title minimum','INSERT INTO drives(employer,title,minimum) VALUES($1,$2,$3) RETURNING id'],
 apply:['student','drive',`INSERT INTO applications(drive,student) SELECT id,$1 FROM drives JOIN students ON owner=$1
    WHERE id=$2 AND gpa>=minimum ON CONFLICT DO NOTHING RETURNING id`],
 shortlist:['employer','application',`UPDATE applications SET status='shortlisted' WHERE id=$2 AND status='applied'
    AND drive IN (SELECT id FROM drives WHERE employer=$1) RETURNING id`],
 offer:['employer','application',`UPDATE applications SET status='placed' WHERE id=$2 AND status='shortlisted'
    AND drive IN (SELECT id FROM drives WHERE employer=$1) RETURNING id`]
};
