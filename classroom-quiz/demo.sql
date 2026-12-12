INSERT INTO quizzes(id,teacher_id,title,questions,published)
VALUES ('12e93e00-b127-4eb3-9c64-222222222228','demo-teacher','Sample number patterns',
  '[{"text":"Which number is even?","options":["Three","Four","Five"],"answer":1}]',true)
ON CONFLICT (id) DO NOTHING;
