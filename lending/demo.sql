INSERT INTO equipment (tag, name) VALUES ('CAM-001', 'Field camera')
ON CONFLICT (tag) DO NOTHING;
