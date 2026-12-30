import React, {useState} from 'react';
import './stack-sample.css';

// Use only the bundled, numeric CSV fixture. File uploads belong to the Flask app.
function SolarSample({csv}) {
  const rows = csv.trim().split(/\r?\n/).slice(1).map(line => line.split(','));
  const arrays = [...new Set(rows.map(row => row[1]))];
  const [name, select] = useState(arrays[0]);
  const [readings, edit] = useState({});
  const selected = rows.filter(row => row[1] === name);
  const target = selected.reduce((sum, row) => sum + Number(row[3]), 0);
  const actual = selected.reduce((sum, row) => sum + (readings[row[0]] ?? Number(row[2])), 0);
  const percent = actual * 100 / target;
  return <>
    <label>Solar array<select value={name} onChange={event => {select(event.target.value); edit({});}}>
      {arrays.map(array => <option key={array}>{array}</option>)}
    </select></label>
    {selected.map(([day, , value, expected]) => <label key={day}>
      {day} · {readings[day] ?? value} kWh
      <input type="range" min="0" max={Math.max(Number(value), 2 * expected)} value={readings[day] ?? value}
        onChange={event => edit({...readings, [day]: event.target.valueAsNumber})}/>
    </label>)}
    <output>{actual} of {target} kWh · {percent.toFixed(1)}% of target</output>
  </>;
}

function ChargeSample() {
  const [queue, update] = useState(['EV-1', 'EV-2', 'EV-3']);
  const [tag, setTag] = useState('');
  const [message, report] = useState('');
  function join(event) {
    event.preventDefault();
    const label = tag.trim().toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9-]{0,15}$/.test(label)) return report('Start with a letter or digit. Use only letters, digits and hyphens.');
    if (queue.includes(label)) return report('This tag is already checked in.');
    if (queue.length >= 100) return report('The station is full.');
    update([...queue, label]);
    setTag('');
    report(label + (queue.length < 2 ? ' is charging.' : ' joined the waiting list.'));
  }
  function remove(tag, active) {
    update(queue.filter(item => item !== tag));
    report(active && queue[2] ? queue[2] + ' moved into charging.' : tag + ' left the queue.');
  }
  return <>
    <form onSubmit={join}>
      <input aria-label="Sample vehicle tag" placeholder="Vehicle tag" maxLength={16} required value={tag} onChange={event => setTag(event.target.value)}/>
      <button className="secondary">Check in</button>
    </form>
    {['Charging','Waiting'].map((title, i) => {
      const tags = i === 0 ? queue.slice(0, 2) : queue.slice(2);
      return <section key={title} aria-label={title}>
        <h3>{title} · {tags.length}</h3>
        {tags.map(item => <div key={item}><strong>{item}</strong>
          <button className="text-button" aria-label={(i ? 'Cancel ' : 'Finish ') + item}
            onClick={() => remove(item, i === 0)}>{i ? 'Cancel' : 'Finish'}</button>
        </div>)}
      </section>;
    })}
    <output>{message}</output>
  </>;
}

function WorkshopSample({id}){
 const [value,set]=useState(0);
 if(id==='splitcircle')return <label>Bo's share of $100<input type="range" min="0" max="100" value={value} onChange={e=>set(+e.target.value)}/><output>Ana pays {100-value} · Bo owes {value}</output></label>;
 if(id==='gridwise')return <label>Peak kWh out of 100<input type="range" min="0" max="100" value={value} onChange={e=>set(+e.target.value)}/><output>Timed rate {(10+value*.2).toFixed(2)} · Flat rate 20</output></label>;
 if(id==='debateflow')return <label>Team pairs<input type="range" min="1" max="16" value={Math.max(1,value)} onChange={e=>set(+e.target.value)}/><output>{Math.max(1,value)*(2*Math.max(1,value)-1)} {value>1?"matches":"match"}</output></label>;
 if(id==='calibratrack')return <label>Days since inspection<input type="range" min="0" max="90" value={value} onChange={e=>set(+e.target.value)}/><output>{value>30?'Overdue by '+(value-30):30-value+' days left'}</output></label>;
 if(id==='labreserve')return <label>Hours reserved<input type="range" min="0" max="24" value={value} onChange={e=>set(+e.target.value)}/><output>{24-value} hours available</output></label>;
 if(id==='spendscope')return <label>Expenses<input type="range" min="0" max="150" value={value} onChange={e=>set(+e.target.value)}/><output>{100-value} left from 100</output></label>;
 if(id==='deploywatch')return <label>Successful releases<input type="range" min="0" max="10" value={value} onChange={e=>set(+e.target.value)}/><output>{value>1?'Roll back to v'+(value-1):'No previous release'}</output></label>;
 if(id==='stockbridge')return <label>Units received<input type="range" min="0" max="10" value={value} onChange={e=>set(+e.target.value)}/><output>{10-value} units in transit</output></label>;
 if(id==='shiftpilot')return <label>Hours assigned<input type="range" min="0" max="8" value={value} onChange={e=>set(+e.target.value)}/><output>{8-value} uncovered hours</output></label>;
 if(id==='dataclean')return <><p>Pune,3 · Pune,3 · Delhi, · Mumbai,2</p><button onClick={()=>set(1)}>Clean sample</button><output>{value?'2 retained · 1 duplicate · 1 incomplete':'4 records'}</output></>;
 if(id==='incidentdesk')return <><output>Checkout · {['Open','Escalated','Resolved'][value]}</output><button disabled={value===2} onClick={()=>set(value+1)}>{value===0?'Escalate':'Resolve'}</button></>;
 if(id==='fleetcare')return <label>Odometer<input type="range" min="0" max="12000" value={value} onChange={e=>set(+e.target.value)}/><output>{10000-value} km until service</output></label>;
 if(id==='carbonscope')return <label>Electricity in kWh<input type="range" min="0" max="200" value={value} onChange={e=>set(+e.target.value)}/><output>{(value*.4).toFixed(1)} kg CO2e at sample factor 0.4</output></label>;
 if(id==='examseat')return <label>Candidates<input type="range" min="0" max="60" value={value} onChange={e=>set(+e.target.value)}/><output>{value>50?'Insufficient capacity':('Hall A · '+Math.min(25,value)+' / Hall B · '+Math.max(0,value-25))}</output></label>;
 if(id==='rategate')return <><output>Quota 3 · Denied {Math.max(0,value-3)}</output><button onClick={()=>set(value+1)}>Simulate request</button></>;
 if(id==='assetpulse')return <label>Month<input type="range" min="0" max="12" value={value} onChange={e=>set(+e.target.value)}/><output>Book value {120000-value*10000} cents</output></label>;
 if(id==='loglens')return <label>Peak latency<input type="range" min="0" max="1500" value={value} onChange={e=>set(+e.target.value)}/><output>p95 of 100, 180, {value} ms · {Math.max(180,value)} ms</output></label>;
 if(id==='scholarflow')return <label>Score<input type="range" min="0" max="100" value={value} onChange={e=>set(+e.target.value)}/><output>{value>=80?'Eligible':'Below minimum'} · Minimum 80%</output></label>;
 if(id==='webhookrelay')return <><output>{['Waiting','HTTP 503','HTTP 200'][value]}</output><button onClick={()=>set((value+1)%3)}>Simulate response</button></>;
 if(id==='grantledger')return <><output>Available {50000-value} cents</output><button disabled={value+12000>50000} onClick={()=>set(value+12000)}>Spend 12000 cents</button></>;
 if(id==='stocksignal')return <label>Units in stock<input type="range" min="0" max="35" value={value} onChange={e=>set(+e.target.value)}/><output>Target 25 · Order {Math.max(0,25-value)}</output></label>;
 if(id==='invoiceflow')return <><output>Balance {3000-value} cents</output><button disabled={value===3000} onClick={()=>set(value+1000)}>Apply 1000 cents</button></>;
 if(id==='jobqueue')return <><output>{['Scheduled','Failed attempt','Retry succeeded'][value]}</output><button disabled={value===2} onClick={()=>set(value+1)}>Run attempt</button></>;
 if(id==='quizforge')return <label>2 + 2 = ?<input type="number" value={value} onChange={e=>set(+e.target.value)}/><output>{value===4?'Correct':'Try again'}</output></label>;
 if(id==='wastewise')return <label>Landfill weight in kg<input type="range" min="0" max="9" value={value} onChange={e=>set(+e.target.value)}/><output>{value} kg landfill with 3 kg recycled · {Math.round(300/(3+value))}% diversion</output></label>;
 if(id==='accessmap')return <><output>Library · Ramp · {value?'Reviewed locally':'Awaiting review'}</output><button onClick={()=>set(1)}>Review observation</button></>;
 if(id==='roomsync')return <><output>{['Atlas available','Atlas booked for 10:00','Slot occupied'][value]}</output><button onClick={()=>set(Math.min(2,value+1))}>Reserve 10:00</button></>;
 return <><output>{['Device received','Assigned to Sam','One part used','Repair completed'][value]}</output><button disabled={value===3} onClick={()=>set(value+1)}>{['Assign','Use part','Close','Closed'][value]}</button></>;
}

export function StackSample({id, source}) {
  const [version, reset] = useState(0);
  const workshop=['splitcircle','gridwise','debateflow','calibratrack','labreserve','spendscope','deploywatch','stockbridge','shiftpilot','dataclean','incidentdesk','fleetcare','carbonscope','examseat','rategate','assetpulse','loglens','scholarflow','webhookrelay','grantledger','wastewise','accessmap','roomsync','repairloop','stocksignal','quizforge','jobqueue','invoiceflow'].includes(id);
  if (!workshop && id !== 'charge' && (id !== 'solar' || !source)) return null;
  return <details className="stack-sample">
    <summary>Try a sample</summary>
    <div key={version}>
      {workshop?<WorkshopSample id={id}/>:id === 'solar' ? <SolarSample csv={source['solar/sample.csv']}/> : <ChargeSample/>}
      <div className="sample-reset"><small>Sample data in this tab only</small>
        <button className="text-button" onClick={() => reset(version + 1)}>Reset</button>
      </div>
    </div>
  </details>;
}
