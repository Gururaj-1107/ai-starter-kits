export const views={
 stock:"SELECT *,sku||' / '||location title FROM stock WHERE $1::text IS NOT NULL ORDER BY sku,location",
 history:'SELECT * FROM movements WHERE $1::text IS NOT NULL ORDER BY id DESC LIMIT 100'
};
export const actions={
 receive:['manager','sku location units',`WITH added AS (INSERT INTO stock(sku,location,units) SELECT $2,$3,$4::integer WHERE $4::integer>0
   ON CONFLICT(sku,location) DO UPDATE SET units=stock.units+excluded.units RETURNING id)
   INSERT INTO movements(actor,bin,delta,reason) SELECT $1,id,$4,'receive' FROM added RETURNING bin id`],
 transfer:['operator','source destination units','SELECT transfer_stock($1,$2,$3,$4) id'],
 count:['manager','source counted',`WITH prior AS (SELECT id,units FROM stock WHERE id=$2 FOR UPDATE),
   updated AS (UPDATE stock SET units=$3 FROM prior WHERE stock.id=prior.id RETURNING stock.id,stock.units-prior.units delta)
   INSERT INTO movements(actor,bin,delta,reason) SELECT $1,id,delta,'count' FROM updated RETURNING bin id`]
};
