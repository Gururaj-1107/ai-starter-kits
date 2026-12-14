export const views={
 bills:`SELECT id,title,cents,period FROM bills WHERE owner=$1 ORDER BY id DESC`,
 shares:`SELECT s.id,b.title,b.period,s.account,s.cents,s.status FROM shares s JOIN bills b ON b.id=s.bill WHERE b.owner=$1 OR s.account=$1 ORDER BY s.id`
};
export const actions={
 split:['organizer','title cents period accounts',`WITH members AS (
   SELECT DISTINCT trim(a) account FROM unnest(string_to_array($5::text,',')) a WHERE trim(a)<>''
 ), parts AS (
   SELECT account,row_number() OVER(ORDER BY account) pos,count(*) OVER() n FROM members
 ), bill AS (
   INSERT INTO bills(owner,title,cents,period)
   SELECT $1,$2,$3::int,$4::date WHERE (SELECT count(*) FROM members) BETWEEN 1 AND LEAST(20,$3::int) RETURNING id,cents
 ), allocations AS (
   INSERT INTO shares(bill,account,cents) SELECT id,account,cents/n+CASE WHEN pos<=cents%n THEN 1 ELSE 0 END FROM bill CROSS JOIN parts RETURNING id
 ) SELECT id FROM bill`],
 report:['member','share',`UPDATE shares SET status='reported' WHERE account=$1 AND id=$2 AND status='due' RETURNING id`],
 confirm:['organizer','share',`UPDATE shares s SET status='settled' FROM bills b WHERE b.id=s.bill AND b.owner=$1 AND s.id=$2 AND status='reported' RETURNING s.id`]
};
