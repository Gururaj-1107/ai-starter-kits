INSERT INTO assignments (id, title, instructions)
VALUES ('9790b6ae-5fc4-4a51-a992-1ace035c1c31', 'Evaluate a public dataset',
  'Write a short assessment of its coverage, quality, and two limitations.')
ON CONFLICT (id) DO NOTHING;
