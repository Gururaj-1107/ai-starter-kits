// RFC 5545 all-day events. Fold by UTF-8 octets without splitting a code point.
function fold(line){
  let part='',size=0;
  for(const char of line){
    const bytes=Buffer.byteLength(char);
    if(size+bytes>75){part+='\r\n ';size=1;}
    part+=char;size+=bytes;
  }
  return part;
}
export function register(app,db,kind){
  const query=kind==='study-planner'?
    "SELECT 'a'||id id,title,due_on day FROM assignments UNION ALL SELECT 's'||s.id,'Study: '||a.title,s.on_date FROM sessions s JOIN assignments a ON s.assignment_id=a.id":
    "SELECT id,title,due_on day FROM grants WHERE status IN ('draft','submitted')";
  app.get('/api/features/calendar',(_req,res)=>{
    const stamp=new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z';
    const events=db.prepare(query).all().flatMap(({id,title,day})=>[
      'BEGIN:VEVENT','UID:'+kind+'-'+id+'@starter.local','DTSTAMP:'+stamp,
      'DTSTART;VALUE=DATE:'+day.replaceAll('-',''),
      'SUMMARY:'+title.replace(/[\\,;]/g,'\\$&').replace(/\r\n?|\n/g,'\\n'),'END:VEVENT']);
    res.attachment('schedule.ics').type('text/calendar').send(['BEGIN:VCALENDAR','VERSION:2.0',
      'PRODID:-//Starter Kits//Schedule//EN',...events,'END:VCALENDAR',''].map(fold).join('\r\n'));
  });
}
