export const views={
  "sessions": "SELECT id,title,slot,CASE WHEN team IS NULL THEN 'available' WHEN advice IS NULL THEN 'reserved' ELSE 'complete' END status,advice FROM sessions WHERE owner=$1 OR team=$1 OR ($2='team' AND team IS NULL) ORDER BY slot"
};
export const actions={
  "offer": [
    "mentor",
    "title slot",
    "INSERT INTO sessions(owner,title,slot) VALUES($1,$2,$3) RETURNING id"
  ],
  "reserve": [
    "team",
    "session",
    "UPDATE sessions SET team=$1 WHERE id=$2 AND team IS NULL AND owner<>$1 RETURNING id"
  ],
  "feedback": [
    "mentor",
    "session advice",
    "UPDATE sessions SET advice=$3 WHERE id=$2 AND owner=$1 AND team IS NOT NULL AND advice IS NULL RETURNING id"
  ]
};
