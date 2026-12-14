export const views={
  "proposals": "SELECT id,title,scope,revision,status,feedback,delivery FROM proposals WHERE owner=$1 OR client=$1 ORDER BY id DESC",
  "history": "SELECT h.id,p.title,h.scope,h.revision,h.feedback FROM history h JOIN proposals p ON p.id=h.proposal WHERE p.owner=$1 OR p.client=$1 ORDER BY h.id DESC"
};
export const actions={
  "propose": [
    "freelancer",
    "title client scope",
    "INSERT INTO proposals(owner,title,client,scope) SELECT $1,$2,$3,$4 WHERE EXISTS(SELECT 1 FROM staff_roles WHERE user_id=$3 AND role='client') RETURNING id"
  ],
  "changes": [
    "client",
    "proposal feedback",
    "UPDATE proposals SET status='changes',feedback=$3 WHERE client=$1 AND id=$2 AND status='sent' RETURNING id"
  ],
  "revise": [
    "freelancer",
    "proposal scope",
    "WITH old AS (SELECT * FROM proposals WHERE owner=$1 AND id=$2 AND status='changes' FOR UPDATE), revised AS (UPDATE proposals p SET scope=$3,revision=p.revision+1,status='sent',feedback=NULL FROM old WHERE p.id=old.id RETURNING p.id) INSERT INTO history(proposal,revision,scope,feedback) SELECT old.id,old.revision,old.scope,old.feedback FROM old JOIN revised USING(id) RETURNING id"
  ],
  "approve": [
    "client",
    "proposal revision",
    "UPDATE proposals SET status='approved' WHERE client=$1 AND id=$2 AND status='sent' AND revision=$3 RETURNING id"
  ],
  "deliver": [
    "freelancer",
    "proposal delivery",
    "UPDATE proposals SET status='delivered',delivery=$3 WHERE owner=$1 AND id=$2 AND status='approved' RETURNING id"
  ],
  "accept": [
    "client",
    "proposal",
    "UPDATE proposals SET status='accepted' WHERE client=$1 AND id=$2 AND status='delivered' RETURNING id"
  ]
};
