import { Workbench } from '../ops/workbench';
import { createRoot } from 'react-dom/client';
import {studio} from '../ops/studio';
const desk = studio('Warehouse Management System',[
  [
    "manager",
    "receive",
    "Receive stock",
    [
      "sku",
      "location",
      "units:number"
    ]
  ],
  [
    "operator",
    "transfer",
    "Move stock",
    [
      "source:stock",
      "destination",
      "units:number"
    ]
  ],
  [
    "manager",
    "count",
    "Reconcile count",
    [
      "source:stock",
      "counted:number"
    ]
  ]
]);

export default function AppScreen() {
  return <Workbench name="Depot" tone="#246158" layout="studio">
    <>{desk}</>
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
