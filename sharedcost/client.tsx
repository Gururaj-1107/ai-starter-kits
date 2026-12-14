import { Workbench } from '../ops/workbench';
import { createRoot } from 'react-dom/client';
import {studio} from '../ops/studio';
const desk=studio('Personal Subscription Sharing',[
  ["organizer","split","Split renewal",["title:text:Subscription","cents:number:Total in cents","period:date:Renewal date","accounts:text:Member account IDs separated by commas"]],
  ["member","report","Report settlement",["share:shares"]],
  ["organizer","confirm","Confirm record",["share:shares"]]
]);
export default function AppScreen(){
  return <Workbench name="Personal Subscription Sharing" tone="#6b359e" layout="ledger">{desk}</Workbench>;
}
createRoot(document.getElementById('root')!).render(<AppScreen />);
