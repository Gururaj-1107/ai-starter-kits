// Compare anonymous page loads from this machine. Never use a signed-in profile.
import {chromium} from 'playwright';
const local='http://127.0.0.1:4181/';
const targets=process.argv.includes('--public')?
 [local,'https://gururaj-1107.github.io/ai-starter-kits/','https://starter-kits.starter-kits-worker.workers.dev/']:[local];
const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
const median=values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)];
async function sample(page,url,warm){
 const response=warm?await page.reload({timeout:20000}):await page.goto(url,{timeout:20000});
 if(!response?.ok())throw Error('HTTP '+response?.status());
 await page.locator('main h1').first().waitFor({timeout:6000});
 await page.waitForTimeout(1400);
 return page.evaluate(()=>{
   const nav=performance.getEntriesByType('navigation')[0];
   const resources=performance.getEntriesByType('resource');
   return {
     firstByteMs:Math.round(nav.responseStart),loadMs:Math.round(nav.loadEventEnd),
     observedLcpMs:Math.round(window.vitals.paint),layoutShift:Math.round(window.vitals.shift*1000)/1000,
     transferredKiB:Math.round([nav,...resources].reduce((sum,e)=>sum+e.transferSize,0)/1024)
   };
 });
}
try{
 for(const url of targets)for(const width of [1366,390]){
  const cold=[],warm=[];
  try{
   for(let i=0;i<3;i++){
    const page=await browser.newPage({viewport:{width,height:840}});
    try{
     await page.addInitScript(()=>{
       window.vitals={paint:0,shift:0};
       new PerformanceObserver(list=>{window.vitals.paint=list.getEntries().at(-1).startTime})
         .observe({type:'largest-contentful-paint',buffered:true});
       new PerformanceObserver(list=>{
         for(const entry of list.getEntries())if(!entry.hadRecentInput)window.vitals.shift+=entry.value;
       }).observe({type:'layout-shift',buffered:true});
     });
     cold.push(await sample(page,url,false));warm.push(await sample(page,url,true));
    }finally{await page.close()}
   }
   for(const [cache,rows] of Object.entries({cold,warm})){
    console.log(JSON.stringify({url,width,cache,...Object.fromEntries(
     Object.keys(rows[0]).map(key=>[key,median(rows.map(r=>r[key]))]))}));
   }
  }catch(e){console.error(url,width,e.message.slice(0,135));process.exitCode=1}
 }
}finally{await browser.close()}
