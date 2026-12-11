import React, { useEffect, useRef, useState } from 'react';
import { inspectArchive } from './project-import.mjs';
import { applyUpgrade, compareUpgrade, describeBaseline, readProjectManifest, reviewProject, stampProject } from './project-version.mjs';
import { historicalBaseline } from './pilot-baselines.mjs';
import { archiveProject, downloadArchive } from './archive.mjs';
import { createInspectionHandoff, createResumeHandoff, excerptPaths } from './resume-handoff.mjs';
import { projectPlanPath, readProjectPlan } from './project-plan.mjs';
import { RecoveredChecklist } from './setup-checklist.jsx';

function snippet(contents) {
  if (contents === undefined) return 'File removed or absent.';
  try {
    const text = typeof contents === 'string' ? contents : new TextDecoder('utf-8', { fatal: true }).decode(contents);
    return text.slice(0, 3000) + (text.length > 3000 ? '\n…' : '');
  } catch { return 'Binary file. No text preview.'; }
}

export default function OpenProject({ prepareProject, configurationIds, makeHandoff, taskAreas, onClose }) {
  const [opened, setOpened] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [choices, setChoices] = useState(new Map());
  const [handoff, setHandoff] = useState(null);
  const [task, setTask] = useState('');
  const [pendingChoice, setPendingChoice] = useState('');
  const request = useRef(0);
  const heading = useRef(null);
  useEffect(() => { heading.current?.focus(); }, []);

  async function open(file) {
    if (!file) return;
    const id = ++request.current;
    setOpened(null);
    setChoices(new Map());
    setHandoff(null);
    setTask('');
    setPendingChoice('');
    setError('');
    setLoading(true);
    try {
      if (file.size > 16 * 1024 * 1024) throw new Error('Choose a ZIP smaller than 16 MiB.');
      const files = inspectArchive(new Uint8Array(await file.arrayBuffer()));
      let project = null;
      try { project = readProjectManifest(files); } catch { /* An ordinary project ZIP can still be inspected. */ }
      const known = project && configurationIds.has(project.configuration);
      const baselines = known ? await Promise.allSettled([
        prepareProject(project.configuration, []).then(describeBaseline), historicalBaseline(project.configuration),
      ]) : [];
      const [current, historical] = baselines.map((result) => result.status === 'fulfilled' ? result.value : null);
      const reviewed = project ? await reviewProject(files, [current, historical].filter(Boolean)) : { project: null, baseline: null, changes: [] };
      const upgrades = reviewed.baseline && historical && current && reviewed.baseline.baselineId !== current.baselineId
        ? compareUpgrade(reviewed, current) : [];
      if (id === request.current) {
        const checklist = readProjectPlan(files.get(projectPlanPath));
        setPendingChoice(checklist?.next ?? '');
        setOpened({ ...reviewed, files, current, upgrades, checklist, title: file.name });
      }
    } catch (error) {
      if (id === request.current) setError(error instanceof Error ? error.message : 'Unable to open the ZIP.');
    } finally {
      if (id === request.current) setLoading(false);
    }
  }

  async function exportProject(upgrade) {
    setError('');
    try {
      const files = upgrade ? await applyUpgrade(opened.files, opened.current, opened.upgrades, choices)
        : await stampProject(opened.files, opened.baseline.files);
      downloadArchive(archiveProject(files), `${opened.project.configuration}-${upgrade ? 'upgraded' : 'versioned'}.zip`);
    } catch (error) { setError(error.message); }
  }

  function reviewTask(event) {
    event.preventDefault();
    setError('');
    setHandoff(null);
    try {
      const fields = new FormData(event.currentTarget);
      const checks = String(fields.get('checks')).split('\n').map((line) => line.trim()).filter(Boolean);
      const chosen = fields.getAll('excerpt').map(String);
      if (!opened.baseline) {
        setHandoff(createInspectionHandoff(opened.files, task, checks, chosen));
        return;
      }
      const files = makeHandoff(opened.project.configuration, opened.files.keys(), [
        { area: String(fields.get('area')), text: task, checks },
      ]);
      if (opened.baseline.baselineId !== opened.current?.baselineId) {
        files.agents = opened.baseline.files.get('AGENTS.md') ?? files.agents;
      }
      setHandoff(createResumeHandoff(opened.files, files, chosen));
    } catch (error) { setError(error.message); }
  }

  return <section className="project-import configure-panel" aria-labelledby="open-project-heading">
    <div className="action-row">
      <h2 id="open-project-heading" tabIndex={-1} ref={heading}>Open existing project</h2>
      <button type="button" className="secondary" onClick={onClose}>Close project</button>
    </div>
    <p>Choose a project ZIP to inspect. Verified Starter Kits exports also show changes from the original. Files stay in this tab.</p>
    <p><a href="./resume-benchmark.json">Resume and upgrade benchmark results</a></p>
    <label>Project ZIP <input type="file" accept=".zip,application/zip" onChange={(event) => void open(event.target.files?.[0])} /></label>
    {loading && <p role="status">Reading the ZIP…</p>}
    {error && <p role="alert">{error}</p>}
    {opened && <div>
      <h3>{opened.title}</h3>
      <p>{opened.project?.configuration ?? 'Project archive'} · {opened.files.size} files</p>
      <RecoveredChecklist checklist={opened.checklist} selection={pendingChoice} onSelection={setPendingChoice}
        onUse={() => { setTask(pendingChoice); setHandoff(null); }} />
      {!opened.baseline ? <>
        <p>Read-only inspection. The original starter baseline could not be verified.</p>
        <details><summary>Files in this archive</summary><ul aria-label="Archive files">
          {[...opened.files.keys()].map((path) => <li key={path}><code>{path}</code></li>)}
        </ul></details>
      </>
        : opened.changes.length === 0 ? <p>Project files match the verified starter baseline.</p>
          : <><h4>Changes from the starter</h4><ul aria-label="Project changes">
            {opened.changes.map(({ path, status }) => <li key={path}><strong>{status}</strong> <code>{path}</code></li>)}
          </ul></>}
      {opened.baseline && opened.project.schemaVersion === 1 &&
        <button type="button" className="secondary" onClick={() => void exportProject(false)}>Download versioned copy</button>}
      {opened.upgrades.length > 0 && <section aria-labelledby="upgrade-heading">
        <h4 id="upgrade-heading">Review starter upgrade</h4>
        <p>Your original ZIP stays intact. Back up your database and follow the upgraded README before using existing data.</p>
        <ul>{opened.upgrades.map(({ path, status, blockedBy }) => <li key={path}>
          <code>{path}</code> {status === 'apply' ? <span>Update from starter</span> :
            <><label>Resolve {path} <select value={choices.get(path) ?? ''} onChange={(event) =>
              setChoices(new Map(choices).set(path, event.target.value))}>
              <option value="">Choose a version</option><option value="local">Keep my change</option>
              <option value="upstream">Use starter change</option>
            </select></label>
            {blockedBy && <p>Using the starter version replaces the overlapping local paths {blockedBy.join(', ')}.</p>}
            <details><summary>Preview both versions</summary><div className="project-versions">
              <div><h5>Your version</h5><pre>{snippet(opened.files.get(path))}</pre></div>
              <div><h5>Starter version</h5><pre>{snippet(opened.current.files.get(path))}</pre></div>
            </div></details></>}
        </li>)}</ul>
        <button type="button" className="primary" disabled={opened.upgrades.some(({ path, status }) => status === 'conflict' && !choices.get(path))}
          onClick={() => void exportProject(true)}>Download upgraded ZIP</button>
      </section>}
      <section aria-labelledby="resume-heading">
        <h4 id="resume-heading">Prepare a resume handoff</h4>
        <form onSubmit={reviewTask} onChange={() => setHandoff(null)}>
          {opened.baseline && <label>Relevant area <select name="area">{taskAreas(opened.project.configuration).map(({ id, label }) =>
            <option key={id} value={id}>{label}</option>)}</select></label>}
          <label>Remaining task <textarea name="task" value={task} required maxLength={700}
            onChange={(event) => setTask(event.target.value)} /></label>
          <label>Acceptance checks, one per line <textarea name="checks" maxLength={2400} /></label>
          <label>Optional excerpts, choose up to three <select name="excerpt" multiple size={4}>
            {excerptPaths(opened.files).map((path) => <option key={path} value={path}>{path}</option>)}
          </select></label>
          <button type="submit" className="secondary">Preview resume handoff</button>
        </form>
        {handoff && <><pre aria-label="Resume handoff preview">{[...handoff.values()].join('\n\n')}</pre>
          <button type="button" className="primary" onClick={() => downloadArchive(archiveProject(handoff), `${opened.project?.configuration ?? 'project'}-handoff.zip`)}>
            Download handoff ZIP</button></>}
      </section>
    </div>}
  </section>;
}
