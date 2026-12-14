import { Workbench } from '../ops/workbench';
import { createRoot } from 'react-dom/client';
import {studio} from '../ops/studio';
const desk=studio('Campus Equipment Maintenance',[
  ["coordinator","fault","Report fault",["title:text:Fault","asset:text:Asset tag"]],
  ["coordinator","assign","Assign technician",["ticket:tickets","technician:text:Technician account ID"]],
  ["technician","repair","Log repair",["ticket:tickets","repair:text:Repair notes"]],
  ["coordinator","verify","Verify repair",["ticket:tickets"]]
]);
export default function AppScreen(){
  return <Workbench name="Campus Equipment Maintenance" tone="#9a4424" layout="ledger">{desk}</Workbench>;
}
createRoot(document.getElementById('root')!).render(<AppScreen />);
