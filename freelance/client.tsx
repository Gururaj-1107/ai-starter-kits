import { Workbench } from '../ops/workbench';
import { createRoot } from 'react-dom/client';
import {studio} from '../ops/studio';
const desk = studio('Freelance Client Workspace',[
  [
    "freelancer",
    "project",
    "Create project",
    [
      "title",
      "client:text:Client account ID"
    ]
  ],
  [
    "freelancer",
    "milestone",
    "Plan milestone",
    [
      "project:projects",
      "title",
      "cents:number"
    ]
  ],
  [
    "freelancer",
    "submit",
    "Send deliverable",
    [
      "milestone:milestones",
      "deliverable"
    ]
  ],
  [
    "client",
    "approve",
    "Accept work",
    [
      "milestone:milestones"
    ]
  ],
  [
    "freelancer",
    "invoice",
    "Issue invoice",
    [
      "milestone:milestones"
    ]
  ],
  [
    "freelancer",
    "settle",
    "Mark paid",
    [
      "milestone:milestones"
    ]
  ]
]);

export default function AppScreen() {
  return <Workbench name="Project room" tone="#64427d" layout="studio">
    <>{desk}</>
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
