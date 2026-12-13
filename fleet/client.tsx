import { Workbench } from '../ops/workbench';
import { createRoot } from 'react-dom/client';
import {studio} from '../ops/studio';
const desk = studio('Vehicle Fleet Management',[
  [
    "dispatcher",
    "assign",
    "Assign vehicle",
    [
      "title:text:Registration",
      "driver:text:Driver account ID"
    ]
  ],
  [
    "driver",
    "trip",
    "Log trip",
    [
      "vehicle:vehicles",
      "km:number:Distance in km",
      "fuel:number:Fuel in liters"
    ]
  ],
  [
    "dispatcher",
    "service",
    "Schedule service",
    [
      "vehicle:vehicles",
      "target:number:Service at km"
    ]
  ]
]);

export default function AppScreen() {
  return <Workbench name="Dispatch center" tone="#965026" layout="queue">
    {desk}
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
