// The three standalone apps do not register their routes through the shared server modules.
export function standalone(id) {
  const tasks = ['Review the release notes', 'Send the campus newsletter', 'Update the schedule']
    .map((title,i) => ({ id: String(i), title, completed: i === 2 }));
  const requests = [{ id: '1', owner: 'requester', title: 'Book a workshop room',
    details: 'Reserve the library studio for 12 students.', status: 'pending', decidedAt: null }];
  const articles = [
    ['Reset your password','Choose Reset password from the sign-in page. Enter your campus email and follow the link sent to your inbox.'],
    ['Join campus Wi-Fi','Select Campus Wi-Fi, enter your campus credentials, and accept the network certificate when prompted.'],
    ['Borrow library equipment','Visit the library desk with your student ID to reserve a laptop or charger. Equipment can be borrowed for one day.'],
  ].map(([title,body],i) => ({ id: i+1, title, body }));
  return ({ path, method, body, user }) => {
    if (path === 'health') return { data: { mode:'local', chatbot:false } };
    if (id === 'help-desk') {
      const q = new URLSearchParams(path.split('?')[1]).get('q') || '';
      const words = text => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
      const terms = words(q).filter(word => word.length > 1 && !'am an are can do does how in is it me my of on the to what when where which with you'.split(' ').includes(word));
      return { data: articles.filter(a => terms.every(word => words(a.title+' '+a.body).includes(word))) };
    }
    if (id === 'tracker') {
      if (method === 'GET') return { data: tasks };
      if (body?.title !== undefined && !body.title.trim()) throw Error('Enter a task title.');
      if (method === 'POST') {
        const task = { id: crypto.randomUUID(), title: body.title.trim(), completed: false };
        tasks.unshift(task);
        return { data: task };
      }
      const i = tasks.findIndex(t => t.id === path.split('/')[1]);
      if (i < 0) throw Error('Task no longer exists.');
      if (method === 'DELETE') { tasks.splice(i,1); return { status:204 }; }
      Object.assign(tasks[i],body);
      return { data: tasks[i] };
    }
    if (path === 'auth/get-session') return { data: { user } };
    if (path === 'me') return { data: { ...user, reviewer: user.role === 'reviewer' } };
    if (path === 'requests') {
      if (method === 'GET') return { data: requests.filter(r => r.owner === user.id) };
      if (!body.title.trim() || !body.details.trim()) throw Error('Enter a title and details.');
      const item = { id: crypto.randomUUID(), owner:user.id, ...body, status:'pending', decidedAt:null };
      requests.unshift(item);
      return { data:item };
    }
    if (user.role !== 'reviewer') throw Error('Choose the reviewer role.');
    const queue = requests.filter(r => r.owner !== user.id && r.status === 'pending');
    if (path === 'reviews') return { data:queue };
    const current = queue.find(r => r.id === path.split('/')[1]);
    if (!current) throw Error('That request is no longer pending.');
    return { data:Object.assign(current,{ status:body.status, decidedAt:new Date().toISOString() }) };
  };
}
