import { Workbench } from '../ops/workbench';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { OpsShell, type User } from '../ops/client';
import { useDesk } from '../local-workspace/desk';

type Course = {id:string;title:string;instructions:string;completedAt?:string|null;assignments?:{email:string;completedAt:string|null}[]};
function Training({user}: {user:User}) {
  const {data,error,busy,act} = useDesk<Course[]>('courses',[]);
  return <>{error && <p role="alert">{error}</p>}
    {user.role==='coordinator' && <section><h2>New training course</h2><form onSubmit={async (event) => {
      event.preventDefault(); const form=event.currentTarget;
      if (await act('courses','POST',Object.fromEntries(new FormData(form)))) form.reset();
    }}><label>Course title <input name="title" maxLength={120} required /></label>
      <label>Training instructions <textarea name="instructions" maxLength={3000} required /></label><button disabled={busy}>Create course</button>
    </form></section>}
    <section><h2>{user.role==='coordinator' ? 'Training coverage' : 'My assigned training'}</h2>
      {!data.length && <p>No training courses here yet.</p>}
      {data.map((course) => <article key={course.id}><h3>{course.title}</h3><p>{course.instructions}</p>
        {user.role==='coordinator' ? <>
          <ul>{course.assignments?.map(({email,completedAt}) => <li key={email}>{email} · {completedAt ? 'Complete' : 'Pending'}</li>)}</ul>
          <form onSubmit={async (event) => {
            event.preventDefault(); const form=event.currentTarget;
            if (await act(`courses/${course.id}/assign`,'POST',Object.fromEntries(new FormData(form)))) form.reset();
          }}><label>Volunteer account ID <input name="volunteer" maxLength={150} required /></label><button disabled={busy}>Assign volunteer</button></form>
        </> : course.completedAt ? <p>Complete</p> : <button disabled={busy}
          onClick={() => void act(`courses/${course.id}/complete`,'POST')}>Mark as complete</button>}
      </article>)}
    </section>
  </>;
}
export default function AppScreen() {
  return <Workbench name="Training desk" tone="#3a4f79" layout="board">
    <OpsShell title="Volunteer Training Matrix">{(user) => <Training user={user} />}</OpsShell>
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
