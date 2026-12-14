import { Workbench } from '../ops/workbench';
import { createRoot } from 'react-dom/client';
import {studio} from '../ops/studio';
const desk=studio('Community Donation Coordination',[
  ["donor","pledge","Pledge items",["title:text:Item","quantity:number"]],
  ["coordinator","schedule","Schedule pickup",["pledge:pledges","slot:datetime-local:Collection time (UTC)"]],
  ["coordinator","collect","Record collection",["pledge:pledges","quantity:number:Items received"]]
]);
export default function AppScreen(){
  return <Workbench name="Community Donation Coordination" tone="#842d56" layout="ledger">{desk}</Workbench>;
}
createRoot(document.getElementById('root')!).render(<AppScreen />);
