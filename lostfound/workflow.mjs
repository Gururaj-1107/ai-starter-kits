export const views={
 items:`SELECT id,title,place,CASE WHEN returned IS NULL THEN 'available' ELSE 'returned' END status FROM items WHERE owner=$1 OR $2='claimant' ORDER BY id DESC`,
 claims:`SELECT c.id,i.title,c.proof,CASE WHEN returned=c.id THEN 'verified and returned' WHEN returned IS NULL THEN 'pending' ELSE 'closed' END status FROM claims c JOIN items i ON i.id=c.item WHERE i.owner=$1 OR c.claimant=$1 ORDER BY c.id`
};
export const actions={
 found:['finder','title place','INSERT INTO items(owner,title,place) VALUES ($1,$2,$3) RETURNING id'],
 claim:['claimant','item proof',`INSERT INTO claims(claimant,item,proof) SELECT $1,id,$3 FROM items WHERE id=$2 AND owner<>$1 AND returned IS NULL RETURNING id`],
 resolve:['finder','claim',`UPDATE items i SET returned=c.id FROM claims c WHERE c.item=i.id AND c.id=$2 AND i.owner=$1 AND returned IS NULL RETURNING i.id`]
};
