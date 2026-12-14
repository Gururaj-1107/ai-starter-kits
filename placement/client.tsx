import { Workbench } from '../ops/workbench';
import { createRoot } from 'react-dom/client';
import {studio} from '../ops/studio';
const desk = studio('Campus Placement Portal',[
  [
    "employer",
    "drive",
    "Post drive",
    [
      "title",
      "minimum:number:Minimum GPA (0-10)"
    ]
  ],
  [
    "student",
    "profile",
    "Save profile",
    [
      "name",
      "gpa:number:GPA (0-10)"
    ]
  ],
  [
    "student",
    "apply",
    "Apply",
    [
      "drive:drives"
    ]
  ],
  [
    "employer",
    "shortlist",
    "Shortlist",
    [
      "application:applications"
    ]
  ],
  [
    "employer",
    "offer",
    "Record placement",
    [
      "application:applications"
    ]
  ]
]);

export default function AppScreen() {
  return <Workbench name="Careers" tone="#285886" layout="studio">
    <>{desk}</>
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
