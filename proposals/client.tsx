import { Workbench } from '../ops/workbench';
import { createRoot } from 'react-dom/client';
import {studio} from '../ops/studio';
const desk=studio('Freelancer Proposal Management',[
  ["freelancer","propose","Send proposal",["title","client:text:Client account ID","scope"]],
  ["client","changes","Request changes",["proposal:proposals","feedback"]],
  ["freelancer","revise","Revise scope",["proposal:proposals","scope"]],
  ["client","approve","Approve revision",["proposal:proposals","revision:number"]],
  ["freelancer","deliver","Deliver work",["proposal:proposals","delivery:text:Deliverable reference"]],
  ["client","accept","Accept delivery",["proposal:proposals"]]
]);
export default function AppScreen(){
  return <Workbench name="Freelancer Proposal Management" tone="#11664d" layout="ledger">{desk}</Workbench>;
}
createRoot(document.getElementById('root')!).render(<AppScreen />);
