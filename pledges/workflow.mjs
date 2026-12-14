export const views={
  "pledges": "SELECT id,title,quantity,collected,quantity-collected AS remaining,slot,CASE WHEN collected=quantity THEN 'fulfilled' WHEN slot IS NULL THEN 'pledged' ELSE 'scheduled' END status FROM pledges WHERE donor=$1 OR coordinator=$1 OR ($2='coordinator' AND coordinator IS NULL) ORDER BY id DESC"
};
export const actions={
  "pledge": [
    "donor",
    "title quantity",
    "INSERT INTO pledges(donor,title,quantity) VALUES($1,$2,$3) RETURNING id"
  ],
  "schedule": [
    "coordinator",
    "pledge slot",
    "UPDATE pledges SET coordinator=$1,slot=$3 WHERE id=$2 AND coordinator IS NULL RETURNING id"
  ],
  "collect": [
    "coordinator",
    "pledge quantity",
    "UPDATE pledges SET collected=collected+$3 WHERE coordinator=$1 AND id=$2 AND $3::int BETWEEN 1 AND quantity-collected RETURNING id"
  ]
};
