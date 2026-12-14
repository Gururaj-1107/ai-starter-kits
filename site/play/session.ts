import type { User } from './transport';

type Reply = { data:unknown; status?:number; filename?:string };
type Pending = { resolve:(result:Reply)=>void; reject:(error:Error)=>void };

export function createSession(starter:string, profiles:User[]) {
  const worker = new Worker(new URL('./worker.mjs',import.meta.url), {type:'module'});
  const pending = new Map<number,Pending>();
  let sequence = 0;
  let failure:Error | undefined;

  function close(reason = 'Demo closed.') {
    failure = new Error(reason);
    worker.terminate();
    for (const item of pending.values()) item.reject(failure);
    pending.clear();
  }
  worker.onerror = e => close(e.message || 'Cannot load this demo. Reload and try again.');
  worker.onmessage = ({ data:{seq,error,result} }) => {
    const item = pending.get(seq);
    if (!item) return;
    pending.delete(seq);
    if (error) item.reject(new Error(error));
    else item.resolve(result);
  };
  function send(data:object) {
    return new Promise<Reply>((resolve,reject) => {
      if (failure) return reject(failure);
      const seq = ++sequence;
      pending.set(seq,{resolve,reject});
      worker.postMessage({seq,...data});
    });
  }
  return { ready:send({ starter, profiles }), send, close };
}
