import { Workbench } from '../ops/workbench';
import { createRoot } from 'react-dom/client';
import {studio} from '../ops/studio';
const desk = studio('Research Collaboration Workspace',[
  [
    "lead",
    "project",
    "Assign study",
    [
      "title",
      "contributor:text:Contributor account ID"
    ]
  ],
  [
    "contributor",
    "experiment",
    "Submit experiment",
    [
      "project:projects",
      "title",
      "notes",
      "citation"
    ]
  ],
  [
    "lead",
    "review",
    "Review experiment",
    [
      "experiment:experiments",
      "feedback"
    ]
  ]
]);

export default function AppScreen() {
  return <Workbench name="Research desk" tone="#365082" layout="studio">
    {desk}
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
