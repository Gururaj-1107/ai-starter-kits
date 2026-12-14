import { Workbench } from '../ops/workbench';
import { createRoot } from 'react-dom/client';
import {studio} from '../ops/studio';
const desk=studio('Hackathon Team Matching',[
  ["captain","vacancy","Post opening",["title:text:Team","skill:text:Skill needed","slot:text:Availability"]],
  ["builder","apply","Apply",["opening:openings","pitch:text:Your skills and availability"]],
  ["captain","invite","Invite builder",["offer:offers"]],
  ["builder","accept","Accept invitation",["offer:offers"]]
]);
export default function AppScreen(){
  return <Workbench name="Hackathon Team Matching" tone="#274ca5" layout="ledger">{desk}</Workbench>;
}
createRoot(document.getElementById('root')!).render(<AppScreen />);
