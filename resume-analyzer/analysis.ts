export const example = {
  role: 'Product designer',
  job: 'Design systems, prototyping, Figma, user research, accessibility, analytics, HTML and CSS.',
  resume: `Maya Chen  •  Product designer
maya@example.com  |  portfolio.example.com

EXPERIENCE
Senior designer  /  Fieldstone
Led user research with 38 customers to redesign onboarding.
Built a component library in Figma across 3 product teams.
Improved checkout completion by 18% with rapid prototyping.

SKILLS
Design systems, accessibility, workshops, HTML

EDUCATION
BA, Interaction Design`,
};
export type Profile = typeof example;
const stop = new Set(
  'and or the this with into that will our for are has you your who have must can from skills experience work working required role requirements preferred plus team including knowledge understanding strong years ability looking should able join using familiar good need'.split(
    ' ',
  ),
);
const phrases = [
  'design systems',
  'user research',
  'machine learning',
  'project management',
  'data analysis',
  'customer service',
  'product management',
  'deep learning',
  'power bi',
  'problem solving',
  'data science',
];
const normalize = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N}+#.]+/gu, ' ')
    .replace(/\.+(?=\s|$)/g, '')
    .trim();

export function analyze({ job, resume }: Profile) {
  const text = ' ' + normalize(resume) + ' ';
  const targets: string[] = [];
  let description = ' ' + normalize(job) + ' ';
  for (const term of phrases) {
    if (!description.includes(' ' + term + ' ')) continue;
    targets.push(term);
    description = description.replaceAll(' ' + term + ' ', ' ');
  }
  const counts = new Map<string, number>();
  for (const word of description.split(/\s+/)) {
    if (
      (word.length >= 3 || /^(ai|ml|ui|ux|go|hr|bi|c#|js)$/.test(word)) &&
      !stop.has(word) &&
      !/^\d+$/.test(word)
    )
      counts.set(word, 1 + (counts.get(word) ?? 0));
  }
  targets.push(
    ...[...counts.keys()].sort((a, b) => counts.get(b)! - counts.get(a)!).slice(0, 24 - targets.length),
  );
  const matched = targets.filter((t) => text.includes(' ' + t + ' '));
  const missing = targets.filter((t) => !matched.includes(t));
  const lines = resume
    .split(/\n|[.!?]\s+/)
    .map((l) => l.trim())
    .filter(Boolean);
  const bullets = lines.filter((l) =>
    /\b(built|led|launched|created|reduced|increased|improved|managed|grew|designed|delivered|automated|developed|shipped|supported|implemented|trained|saved|analyzed|deployed|optimized|coordinated|wrote)\b/i.test(
      l,
    ),
  );
  const metrics = bullets.filter((line) => /\d/.test(line));
  const checks: [string, boolean][] = [
    ['Contact email', /\S+@\S+\.\S+/.test(resume)],
    ['Experience or projects', /\b(experience|employment|projects?)\b/i.test(resume)],
    ['Education or training', /\b(education|degree|certifications?|training)\b/i.test(resume)],
    ['Skills section', /\b(skills|technologies|expertise)\b/i.test(resume)],
  ];
  const coverage = matched.length / Math.max(1, targets.length);
  const structure = checks.filter(([, ok]) => ok).length * 25;
  const impact = Math.min(100, metrics.length * 40 + Math.min(bullets.length, 2) * 10);
  const score = Math.round(coverage * 60 + structure * 0.2 + impact * 0.2);
  const tips = [
    ...(missing.length
      ? ['If you have experience with ' + missing.slice(0, 3).join(', ') + ', describe where you used it.']
      : []),
    ...checks
      .filter(([, ok]) => !ok)
      .map(([label]) => 'Make this easy to find — ' + label.toLowerCase() + '.'),
    ...(metrics.length < 2
      ? [
          'Add a measurable result to ' +
            (bullets.find((l) => !metrics.includes(l))?.slice(0, 100) || 'one project or work bullet') +
            '.',
        ]
      : []),
    'Lead with your strongest result' + (metrics[0] ? ' — “' + metrics[0].slice(0, 120) + '”' : '.'),
  ];
  return {
    matched,
    missing,
    targets,
    score,
    tips,
    stats: [
      ['Role keywords', Math.round(coverage * 100)],
      ['Structure', structure],
      ['Impact', impact],
    ] as const,
  };
}
