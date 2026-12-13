export const views={
  "residents": "SELECT * FROM residents WHERE $2='manager' OR account=$1",
  "dues": "SELECT d.* FROM dues d JOIN residents r ON r.id=d.unit WHERE $2='manager' OR r.account=$1",
  "complaints": "SELECT c.* FROM complaints c JOIN residents r ON r.id=c.unit WHERE $2='manager' OR r.account=$1",
  "visits": "SELECT v.* FROM visitors v JOIN residents r ON r.id=v.unit WHERE $2='manager' OR r.account=$1 ORDER BY v.id DESC LIMIT 100",
  "reservations": "SELECT b.* FROM bookings b JOIN residents r ON r.id=b.unit WHERE $2='manager' OR r.account=$1"
};
export const actions={
  "resident": [
    "manager",
    "account title",
    "INSERT INTO residents(account,title) SELECT $2,$3 WHERE $1<>$2 AND EXISTS(SELECT 1 FROM staff_roles WHERE user_id=$2 AND role='resident') RETURNING id"
  ],
  "dues": [
    "manager",
    "unit cents period",
    "INSERT INTO dues(unit,cents,period) SELECT $2,$3,$4 WHERE $1::text IS NOT NULL RETURNING id"
  ],
  "paid": [
    "manager",
    "due",
    "UPDATE dues SET paid=true WHERE id=$2 AND NOT paid AND $1::text IS NOT NULL RETURNING id"
  ],
  "visitor": [
    "manager",
    "unit title",
    "INSERT INTO visitors(unit,title) SELECT $2,$3 WHERE $1::text IS NOT NULL RETURNING id"
  ],
  "complaint": [
    "resident",
    "title",
    "INSERT INTO complaints(unit,title) SELECT id,$2 FROM residents WHERE account=$1 RETURNING id"
  ],
  "resolve": [
    "manager",
    "issue",
    "UPDATE complaints SET status='resolved' WHERE id=$2 AND status='open' AND $1::text IS NOT NULL RETURNING id"
  ],
  "book": [
    "resident",
    "facility slot",
    "INSERT INTO bookings(unit,facility,slot) SELECT id,lower($2),date_trunc('hour',$3::timestamp) FROM residents WHERE account=$1 AND $3::timestamp>localtimestamp RETURNING id"
  ]
};
