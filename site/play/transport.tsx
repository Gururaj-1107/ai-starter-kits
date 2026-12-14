import React, { createContext, useContext } from 'react';

export type User = { id:string; email:string; role:string };
type ResponseData = { data:unknown; status?:number; filename?:string };
type Transport = (path:string, method?:string, body?:unknown) => Promise<ResponseData>;
export const Profile = createContext<User | null>(null);

// Imported instead of the network clients only in preview modules. Never override window.fetch.
let current: Transport | undefined;
export function attach(send: Transport) {
  current = send;
  return () => { if (current === send) current = undefined; };
}
export async function request(path:string, method='GET', body?:unknown) {
  if (!current) throw Error('Demo session closed.');
  return current(path, method, body);
}
export async function call<T>(path:string, method='GET', body?:unknown):Promise<T> {
  return (await request(path, method, body)).data as T;
}
export async function demoFetch(path:string, options:RequestInit = {}) {
  const result = await request(path.slice(5), options.method, options.body && JSON.parse(String(options.body)));
  return { status:result.status ?? 200, ok:true, json:async () => result.data };
}

export function OpsShell({ title, children }: {title:string;children:(user:User)=>React.ReactNode}) {
  const user = useContext(Profile)!;
  return <main><header><h1>{title}</h1></header>{children(user)}</main>;
}
