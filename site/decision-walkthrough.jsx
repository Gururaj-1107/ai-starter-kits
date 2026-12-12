import React, { useEffect, useRef, useState } from 'react';

const titles = {
  'study-planner': 'Study Planner walkthrough',
  'classroom-quiz': 'Classroom Quiz walkthrough',
  'publishing-desk': 'Content Publishing Desk walkthrough',
};

function Study({ step, next }) {
  return <>
    <h3>Biology revision</h3>
    <p>Thursday · 30 minutes · before Friday’s assignment deadline</p>
    <p role="status">{step ? 'Completed · 30 of 30 planned minutes' : 'Planned · 0 of 30 minutes completed'}</p>
    <button type="button" className="primary" disabled={Boolean(step)} onClick={() => next(1)}>Mark session complete</button>
  </>;
}

function Quiz({ step, next }) {
  const [answer, setAnswer] = useState('');
  return <>
    <h3>Earth science practice</h3>
    <form onSubmit={(event) => { event.preventDefault(); if (answer && !step) next(answer === 'basalt' ? 1 : 2); }}>
      <fieldset disabled={Boolean(step)}>
        <legend>Which rock forms when lava cools?</legend>
        {['basalt', 'chalk', 'marble'].map((option) => <label key={option}>
          <input type="radio" name="sample-answer" value={option} checked={answer === option}
            onChange={() => setAnswer(option)} />{option}
        </label>)}
      </fieldset>
      <button type="submit" className="primary" disabled={!answer || Boolean(step)}>Submit answer</button>
    </form>
    {step > 0 && <p role="status">Your result · {step === 1 ? '1 of 1 correct' : '0 of 1 correct'}</p>}
  </>;
}

function Publishing({ step, next }) {
  const steps = ['Private draft · Author view', 'In review · Publisher view', 'Approved · Publisher view', 'Published · Public view'];
  const actions = ['Request editorial review', 'Approve this revision', 'Publish approved revision'];
  return <>
    <h3>A short guide to the campus garden</h3>
    <p role="status">{steps[step]}</p>
    <p>Follow the path behind the library to find the garden gate.</p>
    {actions[step] && <button type="button" className="primary" onClick={() => next(step + 1)}>{actions[step]}</button>}
  </>;
}

export default function DecisionWalkthrough({ starter, close, useStarter }) {
  const dialog = useRef(null);
  const heading = useRef(null);
  const [step, setStep] = useState(0);
  const [run, setRun] = useState(0);
  const Sample = starter === 'study-planner' ? Study : starter === 'classroom-quiz' ? Quiz : Publishing;
  useEffect(() => {
    const panel = dialog.current;
    panel.showModal();
    heading.current.focus();
    return () => panel.close();
  }, []);
  return <dialog ref={dialog} className="switch-dialog decision-walkthrough" aria-labelledby="walkthrough-title"
    onCancel={(event) => { event.preventDefault(); close(); }}>
    <h2 id="walkthrough-title" ref={heading} tabIndex={-1}>{titles[starter]}</h2>
    <p>Sample walkthrough with synthetic data. Changes stay in this preview and reset when it closes.</p>
    <div className="walkthrough-sample"><Sample key={run} step={step} next={setStep} /></div>
    <div className="action-row">
      <button type="button" className="secondary" onClick={() => { setStep(0); setRun(run + 1); }}>Reset sample</button>
      <button type="button" onClick={close}>Close walkthrough</button>
      <button type="button" className="primary" onClick={useStarter}>Use this starter</button>
    </div>
  </dialog>;
}
