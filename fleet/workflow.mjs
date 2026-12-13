export const views={
  "vehicles": "SELECT *,odometer>=service_at AS service_due FROM vehicles WHERE $2='dispatcher' OR driver=$1",
  "trips": "SELECT * FROM trips WHERE $2='dispatcher' OR driver=$1 ORDER BY id DESC LIMIT 100",
  "utilization": "SELECT v.title,count(t.id) AS trips,coalesce(sum(t.km),0) AS distance_km,coalesce(sum(t.fuel),0) AS liters,count(DISTINCT t.logged::date) AS active_days FROM vehicles v LEFT JOIN trips t ON v.id=t.vehicle WHERE $2='dispatcher' OR v.driver=$1 GROUP BY v.id"
};
export const actions={
  "assign": [
    "dispatcher",
    "title driver",
    "INSERT INTO vehicles(title,driver) SELECT $2,$3 WHERE $1<>$3 AND EXISTS(SELECT 1 FROM staff_roles WHERE user_id=$3 AND role='driver') ON CONFLICT(title) DO UPDATE SET driver=excluded.driver RETURNING id"
  ],
  "trip": [
    "driver",
    "vehicle km fuel",
    "WITH v AS (UPDATE vehicles SET odometer=odometer+$3::int WHERE id=$2 AND driver=$1 AND $3::int>0 RETURNING id) INSERT INTO trips(vehicle,driver,km,fuel) SELECT id,$1,$3::int,$4::numeric FROM v RETURNING id"
  ],
  "service": [
    "dispatcher",
    "vehicle target",
    "UPDATE vehicles SET service_at=$3::int WHERE id=$2 AND $3::int>odometer AND $1::text IS NOT NULL RETURNING id"
  ]
};
