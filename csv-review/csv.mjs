import { InvalidInput } from '../local-workspace/server.mjs';

const maxRows = 500;
const maxColumns = 24;

export function parseCSV(source) {
  const text = source.replace(/^\uFEFF/, '');
  const records = [];
  let record = [];
  let value = '';
  let state = 'start';
  function cell() {
    record.push(value);
    if (record.length > maxColumns || value.length > 500) throw new InvalidInput('Use at most 24 columns and 500 characters per cell.');
    value = '';
    state = 'start';
  }
  function row() {
    cell();
    records.push(record);
    if (records.length > maxRows + 1) throw new InvalidInput('Use at most 500 data rows.');
    record = [];
  }
  for (let i = 0; i < text.length; i++) {
    const character = text[i];
    if (state === 'quoted') {
      if (character !== '"') value += character;
      else if (text[i + 1] === '"') { value += '"'; i++; }
      else state = 'closed';
    } else if (character === ',') cell();
    else if (character === '\r' || character === '\n') {
      if (character === '\r' && text[i + 1] === '\n') i++;
      row();
    } else if (state === 'start' && character === '"') state = 'quoted';
    else if (state === 'closed' || character === '"') throw new InvalidInput('Fix malformed CSV quoting.');
    else { state = 'plain'; value += character; }
  }
  if (state === 'quoted') throw new InvalidInput('Close the quoted CSV field.');
  if (state !== 'start' || record.length) row();
  const [rawHeaders, ...rows] = records;
  const headers = rawHeaders?.map((header) => header.trim());
  if (!headers?.length || !rows.length || headers.some((header) => !header)
    || new Set(headers.map((header) => header.toLowerCase())).size !== headers.length
    || rows.some((entry) => entry.length !== headers.length)) {
    throw new InvalidInput('Use unique headers and the same number of columns on every row.');
  }
  return { headers, rows };
}

export function reviewRows(rows) {
  const keys = rows.map((cells) => JSON.stringify(cells.map((value) => value.trim())));
  const counts = new Map();
  for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
  return rows.map((cells, index) => ({ index, cells, missing: cells.some((value) => !value.trim()),
    duplicate: counts.get(keys[index]) > 1 }));
}

export function stringifyCSV(rows) {
  return rows.map((cells) => cells.map((cell) => {
    const safe = /^[\t\r\n]|^\s*[=+@\-＝＋＠－]/u.test(cell) ? `'${cell}` : cell;
    return `"${safe.replaceAll('"', '""')}"`;
  }).join(',')).join('\r\n') + '\r\n';
}
