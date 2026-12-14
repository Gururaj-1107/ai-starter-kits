export const views={
 openings:`SELECT id,title,skill,slot,CASE WHEN winner IS NULL THEN 'open' ELSE 'filled' END status FROM openings WHERE owner=$1 OR $2='builder' ORDER BY id DESC`,
 offers:`SELECT o.id,t.title,o.pitch,CASE WHEN t.winner=o.id THEN 'matched' WHEN t.winner IS NOT NULL THEN 'closed' WHEN invited THEN 'invited' ELSE 'applied' END status FROM offers o JOIN openings t ON t.id=o.opening WHERE t.owner=$1 OR o.applicant=$1 ORDER BY o.id`
};
export const actions={
 vacancy:['captain','title skill slot','INSERT INTO openings(owner,title,skill,slot) VALUES ($1,$2,$3,$4) RETURNING id'],
 apply:['builder','opening pitch',`INSERT INTO offers(applicant,opening,pitch) SELECT $1,id,$3 FROM openings WHERE id=$2 AND owner<>$1 AND winner IS NULL RETURNING id`],
 invite:['captain','offer',`UPDATE offers o SET invited=true FROM openings t WHERE t.id=o.opening AND o.id=$2 AND t.owner=$1 AND t.winner IS NULL AND NOT invited RETURNING o.id`],
 accept:['builder','offer',`UPDATE openings t SET winner=o.id FROM offers o WHERE o.opening=t.id AND t.winner IS NULL AND o.applicant=$1 AND o.id=$2 AND o.invited RETURNING t.id`]
};
