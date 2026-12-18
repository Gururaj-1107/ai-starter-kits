import React,{useState,useLayoutEffect} from 'react';

function preference() {
  try {
    const saved=localStorage.getItem('site-mode');
    if(saved==='day'||saved==='night')return saved;
  }catch{}
  return matchMedia('(prefers-color-scheme: dark)').matches?'night':'day';
}

export default function Appearance(){
  const [mode,change]=useState(preference);
  useLayoutEffect(()=>{
    document.documentElement.dataset.mode=mode;
    const theme=document.querySelector('meta[name="theme-color"]');
    if(theme)theme.content=getComputedStyle(document.documentElement).getPropertyValue('--page').trim();
    const system=matchMedia('(prefers-color-scheme: dark)');
    const sync=e=>{if(e.type==='change'||e.key==='site-mode'||e.key===null)change(preference())};
    system.addEventListener('change',sync);
    window.addEventListener('storage',sync);
    return ()=>{
      system.removeEventListener('change',sync);
      window.removeEventListener('storage',sync);
    };
  },[mode]);
  const dark=mode==='night';
  return <button className="secondary theme-switch" type="button" aria-label="Dark theme"
    aria-pressed={dark} title={dark?'Switch to light theme':'Switch to dark theme'} onClick={()=>{
      const next=dark?'day':'night';
      change(next);
      try{localStorage.setItem('site-mode',next)}catch{}
    }}>
    <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      {dark?<><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></>:<path d="M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z"/>}
    </svg>
    <span>{dark?'Light theme':'Dark theme'}</span>
  </button>
}
