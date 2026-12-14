import { Workbench } from '../ops/workbench';
import { createRoot } from 'react-dom/client';
import {studio} from '../ops/studio';
const desk=studio('Campus Lost and Found',[
  ["finder","found","List found item",["title:text:Item","place:text:Campus location"]],
  ["claimant","claim","Request return",["item:items","proof:text:Private identifying detail (no contact info)"]],
  ["finder","resolve","Confirm verified handover",["claim:claims"]]
]);
export default function AppScreen(){
  return <Workbench name="Campus Lost and Found" tone="#9b4b13" layout="ledger">{desk}</Workbench>;
}
createRoot(document.getElementById('root')!).render(<AppScreen />);
