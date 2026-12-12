INSERT INTO training_courses(id,title,instructions)
VALUES ('00000000-0000-4000-8000-000000004302','Sample newcomer orientation','Read the fictional orientation notes, then mark the course complete.')
ON CONFLICT DO NOTHING;
