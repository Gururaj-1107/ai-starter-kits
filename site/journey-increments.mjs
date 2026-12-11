// Repeatable implementation examples. They are applied to temporary exports only.
function replace(files, path, marker, replacement) {
  const original = files.get(path);
  if (typeof original !== 'string' || original.split(marker).length !== 2) {
    throw new Error(`Update the journey fixture for ${path}: expected exactly one insertion point.`);
  }
  files.set(path, original.replace(marker, () => replacement));
}

export function addPrintWeek(files) {
  const path = 'study-planner/client.tsx';
  replace(files, path, "import { call } from '../local-workspace/client';",
    "import { call } from '../local-workspace/client';\nimport './print.css';");
  replace(files, path, '  const week = monday(day);',
    "  const week = monday(day);\n  const [loadedWeek, setLoadedWeek] = useState('');");
  replace(files, path, 'if (active) setPlan(result);',
    'if (active) { setPlan(result); setLoadedWeek(week); }');
  replace(files, path, '      setPlan(await call<Plan>(`plan?week=${week}`));',
    '      setPlan(await call<Plan>(`plan?week=${week}`));\n      setLoadedWeek(week);');
  replace(files, path, '  </main>;', `    <button type="button" disabled={busy || loadedWeek !== week} onClick={() => window.print()}>Print selected week</button>
    {loadedWeek === week && plan && <section className="study-print" aria-label="Weekly print view">
      <h2>Week of {week}</h2>
      <p>{plan.planned} min planned · {plan.completed} min completed</p>
      <ul>{plan.sessions.map((session) => <li key={session.id}>{session.title} · {session.onDate} · {session.minutes} min</li>)}</ul>
    </section>}
  </main>;`);
  files.set('study-planner/print.css', `.study-print { display: none; }
@media print {
  main > :not(.study-print) { display: none; }
  main > .study-print { display: block; border: 0; padding: 0; }
}`);
}

export function addRowSearch(files) {
  const path = 'csv-review/client.tsx';
  replace(files, path, '  const [page, setPage] = useState(0);',
    "  const [page, setPage] = useState(0);\n  const [query, setQuery] = useState('');");
  replace(files, path, '  const visible = issuesOnly ? issues : data.rows;', `  const search = query.trim().toLowerCase();
  const visible = (issuesOnly ? issues : data.rows)
    .filter(({ cells }) => cells.some((cell) => cell.toLowerCase().includes(search)));`);
  replace(files, path, '      {editing && <form', `      <label>Search rows <input type="search" value={query}
        onChange={(event) => { setQuery(event.target.value); setPage(0); }} /></label>
      {editing && <form`);
}

// Small standalone reference pages for the same increment checks, using synthetic inputs.
export const scratchStudy = `<!doctype html><meta charset="utf-8"><title>Weekly study print</title>
<style>aside{display:none}@media print{main{display:none}aside{display:block}}</style>
<main><h1>Study planner</h1><label>Week containing <input id="day" type="date" value="2030-01-07"></label>
<button id="print">Print selected week</button></main>
<aside aria-label="Weekly print view"><h2></h2><p></p><ul></ul></aside>
<script>
const weeks = {
  '2030-01-07': [['Algebra revision', 45, true]],
  '2030-01-14': [['Biology experiment', 30, false]],
};
const day = document.querySelector('#day');
function render() {
  const chosen = new Date(day.value + 'T00:00:00Z');
  chosen.setUTCDate(chosen.getUTCDate() - (chosen.getUTCDay() + 6) % 7);
  const monday = chosen.toISOString().slice(0,10);
  const rows = weeks[monday] ?? [];
  document.querySelector('aside h2').textContent = 'Week of ' + monday;
  const minutes = (filter) => rows.filter(filter).reduce((sum, row) => sum + row[1], 0);
  document.querySelector('aside p').textContent = minutes(() => true) + ' min planned · ' + minutes((row) => row[2]) + ' min completed';
  document.querySelector('aside ul').replaceChildren(...rows.map(([text]) => {
    const item = document.createElement('li'); item.textContent = text; return item;
  }));
}
day.addEventListener('input', render);
document.querySelector('#print').addEventListener('click', () => window.print());
render();
</script>`;

export const scratchCsv = `<!doctype html><meta charset="utf-8"><title>Row review</title>
<main><h1>CSV review</h1><label>Search rows <input id="search" type="search"></label>
<label><input id="flagged" type="checkbox"> Show flagged rows only</label>
<table><thead><tr><th>Name</th><th>Team</th><th>Review</th></tr></thead><tbody></tbody></table>
<a id="download" download="cleaned.csv">Download cleaned CSV</a></main>
<script>
const clean = new URLSearchParams(location.search).has('clean');
const rows = clean ? [['Robin','Support'],['Avery','Design']] : [['Robin',''],['Avery','Design']];
const term = document.querySelector('#search');
const flagged = document.querySelector('#flagged');
const download = document.querySelector('#download');
download.hidden = !clean;
if (clean) {
  const csv = [['Name','Team'], ...rows].map(row => row.map(cell => '"' + cell + '"').join(',')).join('\\r\\n') + '\\r\\n';
  download.href = URL.createObjectURL(new Blob([csv], { type:'text/csv' }));
}
function render() {
  const query = term.value.trim().toLowerCase();
  const result = [];
  for (const cells of rows) {
    const needsReview = cells.includes('');
    if ((flagged.checked && !needsReview) || cells.findIndex((cell) => cell.toLowerCase().includes(query)) === -1) continue;
    const row = document.createElement('tr');
    for (const value of [...cells, needsReview ? 'Missing values' : '']) {
      const cell = document.createElement('td'); cell.textContent = value; row.append(cell);
    }
    result.push(row);
  }
  document.querySelector('tbody').replaceChildren(...result);
}
term.addEventListener('input', render); flagged.addEventListener('change', render); render();
</script>`;
