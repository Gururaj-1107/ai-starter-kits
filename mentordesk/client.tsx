import { Workbench } from '../ops/workbench';
import { createRoot } from 'react-dom/client';
import {studio} from '../ops/studio';
const desk=studio('Hackathon Mentor Booking',[
  ["mentor","offer","Offer session",["title:text:Topic","slot:datetime-local:Starting hour (UTC, on the hour)"]],
  ["team","reserve","Book hour",["session:sessions"]],
  ["mentor","feedback","Record advice",["session:sessions","advice"]]
]);
export default function AppScreen(){
  return <Workbench name="Hackathon Mentor Booking" tone="#315098" layout="ledger">{desk}</Workbench>;
}
createRoot(document.getElementById('root')!).render(<AppScreen />);
