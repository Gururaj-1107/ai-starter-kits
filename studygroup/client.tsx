import { Workbench } from '../ops/workbench';
import { createRoot } from 'react-dom/client';
import {studio} from '../ops/studio';
const desk=studio('Collaborative Study Groups',[
  ["tutor","circle","Create group",["title:text:Subject"]],
  ["student","join","Join group",["circle:circles"]],
  ["tutor","schedule","Schedule study session",["circle:circles","title:text:Topic","slot:datetime-local:Start (UTC)"]],
  ["student","share","Share resource",["circle:circles","title","reference:text:Reading reference"]]
]);
export default function AppScreen(){
  return <Workbench name="Collaborative Study Groups" tone="#64358f" layout="ledger">{desk}</Workbench>;
}
createRoot(document.getElementById('root')!).render(<AppScreen />);
