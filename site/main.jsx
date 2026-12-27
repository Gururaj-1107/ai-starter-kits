import {Assembly} from './assembly.jsx';
import './lab.css';
import {constrained} from './fit.mjs';
const Requirements=lazy(()=>import('./requirements.jsx').then(m=>({default:m.Requirements})));
import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
const kitCount=Object.keys(import.meta.glob('../kits/*/{app.py,ChargeQueue.java,pom.xml,go.mod}',{query:'?raw'})).length;
import rawCatalog from 'virtual:catalog';
import { version } from './package.json';
import { createCatalog, recommend } from '../catalog/engine.mjs';
import { parseProjectBrief, recommendProject } from '../catalog/recommend-project.mjs';
import { slots } from '../catalog/schema.mjs';
import { createHandoff, reviewContext } from '../catalog/handoff.mjs';
import { featuredIds, galleryPath } from './featured.mjs';
import { Landing } from './builder.tsx';

import { LandingOverview } from './landing-overview.tsx';
import {catalogLinkFilters} from './catalog-filters.ts';
// Keep failures within the requested panel so a saved plan or open editor survives.
function lazyView(load){
  const View=lazy(load);
  return class Panel extends React.Component {
    state={failed:false};
    static getDerivedStateFromError(){return {failed:true}}
    render(){
      if(!this.state.failed)return <View {...this.props}/>;
      return <section className="demo-unavailable" role="alert">
        <h2>This section could not open</h2>
        <p>Check your connection and save any open work before reloading. Unsaved changes will be lost.</p>
        <button className="secondary" onClick={()=>location.reload()}>Reload page</button>
        <a href={routeHref('catalog')}>Return to catalog</a>
      </section>;
    }
  };
}
const CatalogView=lazyView(()=>import('./catalog-view.tsx').then(m=>({default:m.CatalogView})));
const ProjectMatches=lazyView(()=>import('./project-matches.jsx').then(m=>({default:m.ProjectMatches})));
import { createProjectPlan, projectPlanPath } from './project-plan.mjs';
import { createDelivery, deliveryPath, deliveryStatus, newDeliveryTask, reviewForConfiguration } from './delivery-plan.mjs';
const LocalShelf=lazyView(()=>import("./local-shelf.jsx"));
const WorkspaceTasks = lazyView(() => import('./workspace-tasks.jsx'));
const Workspace=lazyView(()=>import('./workspace.tsx').then(m=>({default:m.Workspace})));
const LoginPage=lazyView(()=>import('./login.tsx').then(m=>({default:m.LoginPage})));
import { pageHeadings, SiteHeader } from './page-shell.jsx';
const LiveDemo=lazyView(()=>import('./live-demo.tsx').then(m=>({default:m.LiveDemo})));
import { readRoute, routeHref, siteHref } from './routes.mjs';
import './fonts.css';
import './site.css';
import './night.css';
import './navigation.css';
const Documentation=lazyView(()=>import('./documentation.tsx').then(m=>({default:m.Documentation})));

const catalog = createCatalog(rawCatalog);
const featured = Array.from(featuredIds, id => catalog.templates.find(t => t.id === id && t.presentation))
  .filter(Boolean).map(starter => ({ ...starter, preview: galleryPath(starter.id) }));
const defaultConfiguration = catalog.templates[0].defaultConfiguration;
const configurationIds = new Set(catalog.templates.flatMap(({ configurations }) => configurations.map(({ id }) => id)));
const OpenProject = lazyView(() => import('./open-project.jsx'));
const Community = lazyView(() => import('./community.jsx'));
const BuildPage = lazyView(() => import('./build-page.jsx').then(({ BuildPage }) => ({ default: BuildPage })));
const Studio = lazyView(()=>import('./plan.jsx'));
const Dashboard=lazyView(()=>import('./dashboard.jsx'));
const Trials=lazyView(()=>import('./trials.jsx'));
const StarterPage=lazyView(()=>import('./starter-page.jsx'));
const pageTitles = {dashboard:'Dashboard',trials:'Usability sessions',starter:'Starter details',
  plan: 'Project Architect',
  catalog: 'Catalog', compare: 'Compare configurations', build: 'Configure starter', open: 'Open existing project',
  saved: 'Saved projects', login: 'Log in', docs: 'Documentation', community: 'Community', demo: 'Live demo',
};
const initialRoute = readRoute(location.href);
if (initialRoute.url.href !== location.href) history.replaceState(history.state, '', initialRoute.url);

async function prepareProject(configuration, tasks) {
  const [{ default: packs }, { composeProject }] = await Promise.all([
    import('virtual:starter-sources'), import('../catalog/compose.mjs'),
  ]);
  const {template,features}=catalog.resolve(configuration);
  const chunks=await Promise.all([template.id,...features.map(f=>'feature-'+f.id)].map(id=>packs[id]()));
  const sources=Object.assign({},...chunks.map(chunk=>chunk.default));
  return composeProject(catalog, sources, configuration, { tasks });
}

import {useIdentity} from './session';
function App() {
  const [compared,setCompared]=useState([]);
  const [saved,setSaved]=useState(()=>{
    try {
      const value=JSON.parse(localStorage.getItem('starter-favorites')??'[]');
      return Array.isArray(value)?value.filter(id=>typeof id==='string'&&/^[a-z][a-z0-9-]{0,63}$/.test(id)):[];
    } catch {return [];}
  });
  React.useEffect(()=>{
    const update=()=>{try{const data=JSON.parse(localStorage.getItem('starter-favorites')||'[]');if(Array.isArray(data))setSaved(data)}catch{}};
    window.addEventListener('favorites-updated',update);
    return ()=>window.removeEventListener('favorites-updated',update);
  },[]);
  const [savedPlan,savePlan]=useState(null);
  const [openedPlan,openPlan]=useState(null);
  function loadPlan(data){
    openPlan(structuredClone(data));
    go(routeHref('plan'));
  }
  const [walkthrough, setWalkthrough] = useState(null);
  const [brief, setBrief] = useState('');
  const [submittedBrief, setSubmittedBrief] = useState('');
  const [requirements, setRequirements] = useState([]);
  const [matchSetup, setMatchSetup] = useState({});
  const [projectName, setProjectName] = useState('');
  const selectionGuide=useRef([]);
  const [searchRevision, setSearchRevision] = useState(0);
  const [selection, setSelection] = useState(() => {
    const configuration = initialRoute.url.searchParams.get('configuration');
    return configurationIds.has(configuration) ? configuration : defaultConfiguration;
  });
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [taskBudget, setTaskBudget] = useState(4000);
  const [taskExcerpts, setTaskExcerpts] = useState([]);
  const [editingTask, setEditingTask] = useState(null);
  const [taskText, setTaskText] = useState('');
  const [taskChecks, setTaskChecks] = useState('');
  const [area, setArea] = useState('');
  const [estimate, setEstimate] = useState(null);
  const [promptIndex, setPromptIndex] = useState(0);
  const [promptPreview, setPromptPreview] = useState(null);
  const [guide, setGuide] = useState('');
  const [fileList, setFileList] = useState(null);
  const [linkStatus, setLinkStatus] = useState('');
  const [route, setRoute] = useState(initialRoute);
  const demo = route.page === 'demo' && catalog.templates.find(({ id }) => id === route.url.searchParams.get('starter'));
  const [visited, setVisited] = useState(() => new Set([initialRoute.page]));
  const [switchTo, setSwitchTo] = useState(null);
  const catalogFilters = useRef(initialRoute.page === 'catalog' ? catalogLinkFilters(initialRoute.url.searchParams) : {});
  const switchDialog = useRef(null);
  const resolved = catalog.resolve(selection);
  const { template, configuration } = resolved;
  const contexts = reviewContext(resolved);
  const selectedArea = contexts.some(({ id }) => id === area) ? area : contexts[0]?.id;
  const activeRequirements = useMemo(() => requirements.map((line) => line.trim()).filter(Boolean), [requirements]);
  const matchResult = useMemo(() => recommendProject(catalog, activeRequirements, matchSetup), [activeRequirements, matchSetup]);
  const recommendedConfigurations = Object.fromEntries(matchResult.suggestions.map(({ template, configuration }) => [template.id, configuration.id]));
  const recommendations = useMemo(() => {
    const order = matchResult.suggestions.map(({ template }) => template.id);
    const expectedOrder = (id) => order.includes(id) ? order.indexOf(id) : order.length;
    return recommend(catalog.templates, activeRequirements.join(' ')).sort((a, b) => expectedOrder(a.template.id) - expectedOrder(b.template.id));
  }, [matchResult, activeRequirements]);
  useEffect(()=>{setFileList(null)},[selection,tasks]);
  const needsReview = tasks.some((task) => task.review === false);
  const selectedPromptIndex = Math.min(promptIndex, Math.max(0, tasks.length - 1));
  const canPrefillTask = !busy && !taskText.trim() && !taskChecks.trim() && editingTask === null && tasks.length < 8;
  function promptKey(list, index, excerpts) {
    return JSON.stringify([configuration.id, list.map(({ text, area, checks, review, prerequisites }) => [text, area, checks, review, prerequisites]), index, excerpts]);
  }
  const handoffKey = promptKey(tasks, selectedPromptIndex, taskExcerpts);
  const checks = taskChecks.split('\n').map((line) => line.trim()).filter(Boolean);
  const checksInvalid = checks.length > 8 || checks.some((line) => line.length > 300);
  const feedback = new URL('https://github.com/Gururaj-1107/ai-starter-kits/issues/new');
  feedback.searchParams.set('template', 'usability-feedback.yml');
  feedback.searchParams.set('release_version', `v${version}`);
  feedback.searchParams.set('configuration', configuration.id);

  useEffect(() => {
    function syncView() { visit(readRoute(location.href)); }
    window.addEventListener('popstate', syncView);
    return () => window.removeEventListener('popstate', syncView);
  }, []);

  useEffect(() => {
    const title = demo ? `${demo.name} demo` : pageTitles[route.page];
    document.title = title ? `${title} | Starter Kits` : 'Starter Kits';
    if (!demo && (route !== initialRoute || route.url.hash)) {
      revealSection(route.url.hash.slice(1) || pageHeadings[route.page], !route.url.hash);
    }
  }, [demo, route.page, route.url.hash]);

  useEffect(() => {
    if (route.page !== 'build') return;
    const id = route.url.searchParams.get('configuration');
    if (id !== selection) select(configurationIds.has(id) ? id : defaultConfiguration, 'keep');
  }, [route]);

  function visit(next) {
    if(next.page!=='saved')savePlan(null);
    if (next.page === 'catalog') catalogFilters.current = catalogLinkFilters(next.url.searchParams);
    setVisited((previous) => previous.has(next.page) ? previous : new Set([...previous, next.page]));
    setRoute(next);
  }

  function go(destination, replace = false) {
    const next = readRoute(destination);
    if (next.page === 'catalog' && !next.url.search && !replace) {
      next.url.search = new URLSearchParams(catalogFilters.current).toString();
    }
    if (next.url.href !== location.href) history[replace ? 'replaceState' : 'pushState'](null, '', next.url);
    visit(next);
    if (next.url.href === route.url.href) revealSection(next.url.hash.slice(1) || pageHeadings[next.page], !next.url.hash);
  }

  function revealSection(id, atTop = false) {
    requestAnimationFrame(() => {
      const element = document.getElementById(id);
      if (!element) return;
      if (atTop) window.scrollTo({ top: 0, behavior: 'instant' });
      else element.scrollIntoView({ behavior: 'instant' });
      element.focus({ preventScroll: true });
    });
  }

  function navigate(event, destination = event.currentTarget.href) {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const { page, url } = readRoute(new URL(destination, location.href).href);
    if (page === 'build') {
      const id = url.searchParams.get('configuration');
      openBuild(configurationIds.has(id) ? id : selection, undefined, url);
    } else go(url.href);
  }

  function select(id, decision) {
    if (id === selection) return true;
    const next = catalog.resolve(id);
    const switching = next.template.id !== template.id;
    if (switching && !decision && (tasks.length || taskText.trim() || taskChecks.trim())) return false;
    setStatus('');
    setError('');
    setEstimate(null);
    setGuide('');
    setFileList(null);
    setLinkStatus('');
    setTaskExcerpts([]);
    if (switching && decision !== 'keep') {
      setTasks([]);
      setTaskText('');
      setTaskChecks('');
      setEditingTask(null);
    } else {
      const nextAreas = new Set(reviewContext(next).map(({ id }) => id));
      setTasks(reviewForConfiguration(tasks, switching ? new Set() : nextAreas));
    }
    if (switching) {
      setProjectName('');
      setPromptIndex(0);
      setArea('');
      setWalkthrough(null);
    }
    setSelection(id);
    return true;
  }

  function openBuild(id, decision, destination) {
    const current = new URL(location.href);
    const target = destination ?? new URL(routeHref('build'));
    const filters = { ...catalogLinkFilters(current.searchParams), ...catalogLinkFilters(target.searchParams) };
    const href = routeHref('build', { configuration: id, ...filters }, target.hash);
    if (!select(id, decision)) {
      setSwitchTo({ id, href });
      switchDialog.current.showModal();
      return;
    }
    go(href, route.page === 'build' && !target.hash);
  }

  function resetTaskForm() {
    setEditingTask(null);
    setTaskText('');
    setTaskChecks('');
  }

  function prefillTask({ text, checks = [], area }) {
    setTaskText(text);
    setTaskChecks(checks.join('\n'));
    if (area) setArea(area);
    if (route.page !== 'saved') return go(routeHref('saved', {}, 'project-tasks'));
    requestAnimationFrame(() => document.getElementById('remaining-task')?.focus());
  }

  const [inspired,inspire]=useState(null);
  function startSimilar(item,brief,text,preset,check){
    if(item.runtime){
      inspire({id:item.id,text,check});
      go(routeHref('starter',{id:item.id}));
      return;
    }
    if((tasks.length||taskText.trim()||taskChecks.trim()||submittedBrief)&&!confirm('Replace the current brief and task list in this tab? Save your previous work first.'))return;
    const id=preset||item.defaultConfiguration;
    openBuild(id,'discard');
    resetTaskForm();
    setBrief(brief);submitBrief(brief);
    setTasks([newDeliveryTask({text,checks:[check],area:reviewContext(catalog.resolve(id))[0]?.id||''})]);
    setPromptIndex(0);setTaskExcerpts([]);setEstimate(null);setFileList(null);
  }

  function submitBrief(value) {
    if(!value)selectionGuide.current=[];
    const parsed = parseProjectBrief(value);
    setRequirements(parsed.requirements);
    setMatchSetup(parsed.setup);
    setSubmittedBrief(value);
    setSearchRevision((revision) => revision + 1);
  }

  async function copyConfiguration() {
    const url = routeHref('build', { configuration: configuration.id, ...catalogLinkFilters(new URL(location.href).searchParams) });
    try {
      await navigator.clipboard.writeText(url);
      setLinkStatus('Configuration link copied.');
    } catch {
      setLinkStatus(url);
    }
  }

  function compatible(slot, value) {
    if(configuration.modules[slot]===value)return configuration;
    return template.configurations.find((candidate) => slots.every((key) =>
      candidate.modules[key] === (key === slot ? value : configuration.modules[key]),
    ));
  }

  async function download() {
    setBusy('download');
    setError('');
    setStatus('');
    try {
      const [files, { archiveProject, downloadArchive }, { stampProject }] = await Promise.all([
        prepareProject(configuration.id, tasks), import('./archive.mjs'), import('./project-version.mjs'),
      ]);
      const {projectDocs}=await import('../catalog/project-docs.mjs');
      const verified = new Set([...deliveryStatus(tasks)].filter(([, state]) => state === 'verified').map(([id]) => id));
      const ready = projectDocs(files,resolved,tasks,{active:selectedPromptIndex,verified,name:projectName});
      const next = tasks.findIndex(task=>task.id===ready?.id);
      files.set(projectPlanPath,createProjectPlan(resolved,projectName,tasks,next,new Set(),verified));
      if (tasks.length) files.set(deliveryPath,JSON.stringify(createDelivery(configuration.id,tasks,ready?.id),null,2));
      downloadArchive(archiveProject(await stampProject(files)), `${configuration.id}.zip`);
      setStatus('Download started. Open PROJECT.md in the ZIP, then follow README.md for startup checks.');
    } catch (error) {
      setError(error instanceof Error && !(error instanceof TypeError) ? error.message
        : 'Unable to prepare the project. Check your connection and reload to try again.');
    } finally {
      setBusy(null);
    }
  }

  async function estimateTokens() {
    setError('');
    setBusy('estimate');
    try {
      const [files, { handoffInput, inputTokens }] = await Promise.all([
        prepareProject(configuration.id, tasks), import('./tokenizer.mjs'),
      ]);
      setEstimate(inputTokens(handoffInput(files)));
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Unable to estimate tokens.');
    } finally {
      setBusy(null);
    }
  }

  async function previewTask(list = tasks, index = selectedPromptIndex, excerpts = taskExcerpts) {
    if (list.some(task => task.review === false) || deliveryStatus(list).get(list[index]?.id) === 'blocked') return;
    setBusy('estimate');
    setError('');
    try {
      const [files, { inputTokens, handoffInput }] = await Promise.all([
        prepareProject(configuration.id, list), import('./tokenizer.mjs'),
      ]);
      const path = `prompts/task-${index + 1}.md`;
      const agents = files.get('AGENTS.md');
      const { createResumeHandoff } = await import('./resume-handoff.mjs');
      const selected = createResumeHandoff(files, { agents, prompts: [{ path, contents: files.get(path) }] }, excerpts);
      setPromptPreview({ key: promptKey(list, index, excerpts), agents, path, prompt: selected.get(path), tokens: inputTokens(handoffInput(selected)) });
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to preview the handoff.'); }
    finally { setBusy(null); }
  }

  async function downloadTask() {
    if (promptPreview?.key !== handoffKey || promptPreview.tokens > taskBudget) return;
    setBusy('download');
    setError('');
    try {
      const { archiveProject, downloadArchive } = await import('./archive.mjs');
      const files = new Map([['AGENTS.md', promptPreview.agents], [promptPreview.path, promptPreview.prompt]]);
      downloadArchive(archiveProject(files), `${configuration.id}-handoff-task-${selectedPromptIndex + 1}.zip`);
    } catch {
      setError('Unable to download the selected handoff. Try again.');
    } finally { setBusy(null); }
  }

  const identity=useIdentity(route.page);
  const workspaceDraft=savedPlan?{schemaVersion:1,configuration:savedPlan.configuration,blueprint:savedPlan,brief:'',tasks:[]}:{ schemaVersion: 1, configuration: selection, brief, tasks: tasks.map(({ text, area, checks }) => ({ text, area, checks })) };
  const openDraft=(draft) => {
            if (!configurationIds.has(draft.configuration)) { setError('This saved configuration is no longer available.'); return; }
            if(draft.blueprint){loadPlan(draft.blueprint);return;}
            openBuild(draft.configuration, 'discard');
            setProjectName('');
            setBrief(draft.brief);
            submitBrief(draft.brief);
            setTasks(draft.tasks.map((task) => newDeliveryTask(task)));
            setTaskExcerpts([]);
            resetTaskForm();
            setEstimate(null);
            setFileList(null);
          };
  useEffect(()=>{
    const query=matchMedia('(prefers-reduced-motion: reduce), (max-width: 740px)');
    let dispose,stopped=false,observer;
    function attach(){
      const hero=document.querySelector('.landing-copy,.community-hero[data-gallery=true]');
      if(!hero)return;
      if(hero.querySelector('.lab-orbit,.lab-static'))return;
      const el=document.createElement('canvas');
      el.width=el.height=540;el.setAttribute('aria-hidden','true');el.className='lab-static';
      hero.prepend(el);
      if(!query.matches)import('./orbit.mjs').then(({orbit})=>{
        if(stopped||!el.isConnected||query.matches)return;
        dispose?.();dispose=orbit(el);
        if(dispose)el.className='lab-orbit';
      }).catch(()=>{});
    }
    function reset(){
      dispose?.();dispose=null;
      document.querySelectorAll('.lab-orbit,.lab-static').forEach(el=>el.remove());
      attach();
    }
    if(['home','community'].includes(route.page)){
      observer=new MutationObserver(attach);observer.observe(document.querySelector('.site-main'),{childList:true,subtree:true});
      query.addEventListener('change',reset);attach();
    }
    return ()=>{stopped=true;observer?.disconnect();query.removeEventListener('change',reset);dispose?.();document.querySelectorAll('.lab-orbit,.lab-static').forEach(el=>el.remove())}
  },[route.page]);
  const site = <div data-lab={route.page} className="site-shell"  hidden={Boolean(demo)}>
    <a className="skip-link" href={`#${pageHeadings[route.page]}`}>Skip to content</a>
    <SiteHeader page={route.page} navigate={navigate} />
    <main className="site-main">
      <Suspense fallback={<p className="page-loading" role="status">Loading page...</p>}>
      {route.page==='dashboard'&&<Dashboard key={identity.user?.id} catalog={catalog} prepare={prepareProject} navigate={navigate} onOpen={openDraft}/>}
      {route.page==='trials'&&<Trials/>}
      {route.page==='starter'&&<StarterPage inspired={inspired} saved={saved} setSaved={setSaved} compared={compared} setCompared={setCompared} catalog={catalog} key={route.url.href} id={route.url.searchParams.get('id')} initialPreset={route.url.searchParams.get('preset')} prepare={prepareProject} navigate={navigate} matches={matchResult}/>}
      <dialog ref={switchDialog} className="switch-dialog" aria-labelledby="switch-title" onClose={() => setSwitchTo(null)}>
        <h2 id="switch-title">Switch starters?</h2>
        <p>Keep your work and review it for the new starter, or discard it.</p>
        <form method="dialog" className="switch-actions" onSubmit={(event) => {
          const decision = event.nativeEvent.submitter.value;
          if (switchTo && decision !== 'cancel') openBuild(switchTo.id, decision, new URL(switchTo.href));
        }}>
          <button value="cancel" autoFocus>Stay here</button>
          <button value="discard">Discard tasks and switch</button>
          <button value="keep" className="primary">Keep tasks and switch</button>
        </form>
      </dialog>

      {visited.has('plan')&&<div hidden={route.page!=='plan'}>
        <Suspense fallback={<p className="page-loading" role="status">Opening Project Architect...</p>}>
          <Studio catalog={catalog} prepareProject={prepareProject} opened={openedPlan} onSave={data=>{savePlan(data);go(routeHref('saved'));}}/>
        </Suspense>
      </div>}
      {route.page === 'home' && <section className="intro" aria-labelledby="page-title">
        <Landing featured={featured} count={catalog.templates.length+kitCount} onSelectFeatured={openBuild} navigate={navigate} />
        <LandingOverview />
        <Assembly navigate={navigate}/>
      </section>}
      {route.page === 'login' && <LoginPage navigate={navigate} onSuccess={()=>go(routeHref('dashboard'))} />}
      {route.page === 'demo' && !demo && <section className="demo-unavailable" aria-labelledby="demo-heading">
        <h1 id="demo-heading" tabIndex={-1}>Demo unavailable</h1>
        <a href={routeHref('catalog')} onClick={navigate}>Browse starters</a>
      </section>}
      {route.page === 'docs' && <Documentation onBrowse={navigate} />}
      {route.page === 'community' && <Suspense fallback={<p className="page-loading" role="status">Opening Community…</p>}>
        <Community catalog={catalog} start={startSimilar} key={(identity.user?.id||'guest')+route.url.search} listingId={route.url.searchParams.get('template')} creatorId={route.url.searchParams.get('creator')} navigate={navigate} />
      </Suspense>}

      {visited.has('catalog') && <div hidden={route.page !== 'catalog'}>
        <CatalogView brief={submittedBrief} saved={saved} compared={compared} setCompared={setCompared} navigate={navigate} key={searchRevision} entries={recommendations} features={rawCatalog.features} selected={template.id} recommendedConfigurations={recommendedConfigurations}
          hasBrief={Boolean(submittedBrief)} busy={Boolean(busy)} onSelect={openBuild}
          publicFilters={route.page === 'catalog' ? catalogLinkFilters(route.url.searchParams) : catalogFilters.current}
          onFiltersChange={(filters) => go(routeHref('catalog', filters), true)}>
          <form className="brief-form" onSubmit={(event) => {
            event.preventDefault();
            selectionGuide.current=new FormData(event.currentTarget).getAll('constraint');
            const values=selectionGuide.current;
            const exclusions=(values[8]||'').split(',').map(v=>v.trim()).filter(Boolean).map(v=>'Exclude '+v);
            submitBrief([brief.trim(),...values.slice(0,7),...exclusions].filter(Boolean).join('. ')+
              (values[7]?' · Required '+values[7]:'')+(values[9]?' · Optional '+values[9]:''));
            revealSection('browse-heading');
          }}>
            <div className="brief-label"><label htmlFor="brief">Project brief</label>
              <p id="brief-note">Find from my brief. Stays in this tab unless you save it.</p></div>
            <textarea id="brief" aria-describedby="brief-note" maxLength={1500} rows={2} value={brief} onChange={(event) => setBrief(event.target.value)}
              placeholder="A campus help desk with searchable articles?" />
            <Suspense fallback={null}><Requirements guide={selectionGuide}/></Suspense>
            <button type="submit" className="primary">Find starters <span aria-hidden="true">→</span></button>
            {submittedBrief && <div className="brief-results">
              {constrained(submittedBrief) ? <button type="button" className="text-button" onClick={()=>{setBrief('');submitBrief('')}}>Clear stack requirements and brief</button> : <>
              <p role="status">{matchResult.blockers.length ? 'No tested configuration meets the required setup.' :
                `${matchResult.suggestions.length} suggested ${matchResult.suggestions.length === 1 ? 'starter' : 'starters'}`}</p>
              <button type="button" className="text-button" onClick={() => go(routeHref('compare', catalogFilters.current))}>Compare matches and requirements</button>
              </>}
            </div>}
          </form>
        </CatalogView>
        <a className="back-to-catalog" href={routeHref('compare',catalogFilters.current)} onClick={navigate}>Compare configurations</a>
      </div>}
      {visited.has('compare') && <div className="compare-page" hidden={route.page !== 'compare'}>
        <ProjectMatches key={searchRevision} active={Boolean(submittedBrief)} requirements={requirements} onRequirements={setRequirements}
          setup={matchSetup} onSetup={setMatchSetup} result={matchResult} busy={Boolean(busy)} onSelect={openBuild} />
      </div>}
      {visited.has('build') && <div hidden={route.page !== 'build'}>
        <Suspense fallback={<p className="page-loading" role="status">Opening configuration…</p>}>
          <BuildPage navigate={navigate} revealSection={revealSection}
            project={{ resolved, activeRequirements, eligible: matchResult.eligible.some(row=>row.configuration.id===selection), features:catalog.features,
              liveDemo: true, projectName, busy, status, error, linkStatus, fileList }}
            editor={{ tasks, pendingEdits: Boolean(editingTask !== null || taskText.trim() || taskChecks.trim()), needsReview, canPrefillTask, walkthrough }}
            actions={{ select: openBuild, copyConfiguration, setProjectName, compatible, download, setFileList, setBusy, setError, prepareProject, prefillTask, setWalkthrough }} />
        </Suspense>
      </div>}
      {visited.has('open') && <div hidden={route.page !== 'open'}>
        <Suspense fallback={<p className="page-loading" role="status">Opening ZIP tools…</p>}>
          <OpenProject catalog={catalog} onPlan={loadPlan} prepareProject={prepareProject} configurationIds={configurationIds} onClose={() => {
            setVisited((previous) => new Set([...previous].filter((page) => page !== 'open')));
            go(routeHref('catalog'));
          }}
            makeHandoff={(configurationId, paths, tasks) => createHandoff(catalog.resolve(configurationId), paths, tasks)}
            taskAreas={(configurationId) => reviewContext(catalog.resolve(configurationId))} />
        </Suspense>
      </div>}
      {route.page === 'saved' && <div className="saved-page">
        {savedPlan&&<p>Saving the reviewed blueprint for {savedPlan.name}. <button onClick={()=>go(routeHref('plan'))}>Return to plan</button></p>}
        <Workspace key={identity.user?.id||identity.mode} readyToSave={Boolean(savedPlan)||!needsReview} exporting={Boolean(busy)} onLocalExport={savedPlan?async()=>{
          const {downloadArchive}=await import('./archive.mjs');
          downloadArchive(JSON.stringify(savedPlan,null,2),savedPlan.slug+'.blueprint.json','application/json');
        }:download}
          draft={workspaceDraft} onOpen={openDraft} />
        {visited.has('build') && !savedPlan && <WorkspaceTasks resolved={resolved} projectName={projectName} busy={busy} navigate={navigate}
            focusTask={route.url.hash === '#project-tasks'}
            editor={{ tasks, taskText, taskChecks, contexts, selectedArea, editingTask, checks, checksInvalid, needsReview, canPrefillTask, taskBudget, taskExcerpts,
              guide, estimate, selectedPromptIndex, promptPreview, handoffKey }}
            actions={{ setBusy, setError, prepareProject,
              prefillTask, setGuide, setTasks, setEditingTask, setArea, setTaskText, setTaskChecks, resetTaskForm, setEstimate, setPromptIndex,
              previewTask, downloadTask, estimateTokens, setTaskBudget, setTaskExcerpts }} />}
        <LocalShelf catalog={catalog} draft={workspaceDraft} onOpen={openDraft} readyToSave={Boolean(savedPlan)||!needsReview}/>
        {error && <p className="error" role="alert">{error}</p>}
      </div>}
    </Suspense></main>
    <footer>
      {route.page === 'build' && <a href={feedback.href}>Give feedback on this configuration</a>}
      <a href={routeHref('trials')} onClick={navigate}>Usability sessions</a>
      <a href={routeHref('trials',null,'#benchmarks')} onClick={navigate}>Compare token usage</a>
      <a href={siteHref('benchmark-results.json')}>Offline benchmark results</a>
      <a href="https://github.com/Gururaj-1107/ai-starter-kits">GitHub source</a>
      <a href="https://github.com/Gururaj-1107/ai-starter-kits/releases/latest">Latest release</a>
      <a href={siteHref('third-party-notices.txt')}>Third-party notices</a>
    </footer>
  </div>;

  return <>
    {site}
    {demo && <Suspense fallback={<p className="page-loading" role="status">Opening live demo...</p>}><LiveDemo key={demo.id} starter={demo.id} configuration={demo.defaultConfiguration} navigate={navigate} /></Suspense>}
  </>;
}

createRoot(document.getElementById('root')).render(<App />);
