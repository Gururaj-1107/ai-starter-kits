export const views={
  "projects": "SELECT * FROM projects WHERE (lead=$1 AND $2='lead') OR (contributor=$1 AND $2='contributor')",
  "experiments": "SELECT e.* FROM experiments e JOIN projects p ON e.project=p.id WHERE (lead=$1 AND $2='lead') OR (contributor=$1 AND $2='contributor')"
};
export const actions={
  "project": [
    "lead",
    "title contributor",
    "INSERT INTO projects(title,lead,contributor) SELECT $2,$1,$3 WHERE $1<>$3 AND EXISTS(SELECT 1 FROM staff_roles WHERE user_id=$3 AND role='contributor') RETURNING id"
  ],
  "experiment": [
    "contributor",
    "project title notes citation",
    "INSERT INTO experiments(project,title,notes,citation) SELECT id,$3,$4,$5 FROM projects WHERE id=$2 AND contributor=$1 RETURNING id"
  ],
  "review": [
    "lead",
    "experiment feedback",
    "UPDATE experiments e SET status='reviewed',feedback=$3 FROM projects p WHERE e.id=$2 AND e.project=p.id AND p.lead=$1 AND e.status='submitted' RETURNING e.id"
  ]
};
