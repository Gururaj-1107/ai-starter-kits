import { z } from 'zod';
import { workspace } from '../ai-workspace/server.mjs';

const profile = z.strictObject({
  role: z.string().trim().min(1).max(100),
  job: z.string().trim().min(3).max(12000),
  resume: z.string().trim().min(10).max(40000),
});
workspace(
  'resume-analyzer',
  profile,
  profile,
  'You are a writing coach. Compare the resume with the role. Suggest three specific improvements and rewrite one bullet. Preserve the facts and never invent skills, outcomes or numbers. Do not rank applicants.',
  30,
);
