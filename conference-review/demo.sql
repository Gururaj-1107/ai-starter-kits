INSERT INTO "user" (id,name,email,"emailVerified","createdAt","updatedAt")
VALUES ('conference-demo-author','Sample presenter','conference-demo@example.invalid',false,now(),now()) ON CONFLICT DO NOTHING;
INSERT INTO proposals(id,author_id,title,abstract)
VALUES ('00000000-0000-4000-8000-000000004101','conference-demo-author','Sample transit workshop','A fictional proposal about mapping safer walking routes.') ON CONFLICT DO NOTHING;
