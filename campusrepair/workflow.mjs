export const views={
  "tickets": "SELECT id,title,asset,reported,technician,repair,repaired,CASE WHEN verified THEN 'verified' WHEN repair IS NOT NULL THEN 'repaired' WHEN technician IS NULL THEN 'open' ELSE 'assigned' END status FROM tickets WHERE owner=$1 OR technician=$1 ORDER BY id DESC"
};
export const actions={
  "fault": [
    "coordinator",
    "title asset",
    "INSERT INTO tickets(owner,title,asset) VALUES ($1,$2,$3) RETURNING id"
  ],
  "assign": [
    "coordinator",
    "ticket technician",
    "UPDATE tickets SET technician=$3 WHERE id=$2 AND owner=$1 AND technician IS NULL AND EXISTS(SELECT 1 FROM staff_roles WHERE user_id=$3 AND role='technician') RETURNING id"
  ],
  "repair": [
    "technician",
    "ticket repair",
    "UPDATE tickets SET repair=$3,repaired=now() WHERE technician=$1 AND id=$2 AND repair IS NULL RETURNING id"
  ],
  "verify": [
    "coordinator",
    "ticket",
    "UPDATE tickets SET verified=true WHERE owner=$1 AND id=$2 AND repair IS NOT NULL AND NOT verified RETURNING id"
  ]
};
