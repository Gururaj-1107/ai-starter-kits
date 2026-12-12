INSERT INTO articles(author_id,slug,title,body,state,public_title,public_body,public_revision)
VALUES ('demo-author','sample-community-news','Sample community news','A synthetic published announcement.',
  'published','Sample community news','A synthetic published announcement.',1)
ON CONFLICT (slug) DO NOTHING;
