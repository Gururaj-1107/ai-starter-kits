import { Workbench } from '../ops/workbench';
import { createRoot } from 'react-dom/client';
import {studio} from '../ops/studio';
const desk = studio('Apartment Society Management',[
  [
    "manager",
    "resident",
    "Register unit",
    [
      "account:text:Resident account ID",
      "title:text:Unit"
    ]
  ],
  [
    "manager",
    "dues",
    "Post dues",
    [
      "unit:residents",
      "cents:number",
      "period:date"
    ]
  ],
  [
    "manager",
    "paid",
    "Confirm payment",
    [
      "due:dues"
    ]
  ],
  [
    "manager",
    "visitor",
    "Check visitor in",
    [
      "unit:residents",
      "title:text:Visitor"
    ]
  ],
  [
    "resident",
    "complaint",
    "Report issue",
    [
      "title"
    ]
  ],
  [
    "manager",
    "resolve",
    "Resolve complaint",
    [
      "issue:complaints"
    ]
  ],
  [
    "resident",
    "book",
    "Book one hour",
    [
      "facility",
      "slot:datetime-local"
    ]
  ]
]);

export default function AppScreen() {
  return <Workbench name="Resident services" tone="#275575" layout="ledger">
    {desk}
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
