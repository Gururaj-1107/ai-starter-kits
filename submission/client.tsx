import { Workbench } from '../ops/workbench';
import { createRoot } from 'react-dom/client';
import {studio} from '../ops/studio';
const desk = studio('Hackathon Submission Hub',[
  [
    "organizer",
    "challenge",
    "Open challenge",
    [
      "title",
      "deadline:datetime-local"
    ]
  ],
  [
    "participant",
    "register",
    "Register team",
    [
      "challenge:challenges",
      "name"
    ]
  ],
  [
    "participant",
    "revise",
    "Submit revision",
    [
      "team:teams",
      "title",
      "summary"
    ]
  ],
  [
    "organizer",
    "approve",
    "Approve latest revision",
    [
      "revision:revisions"
    ]
  ],
  [
    "organizer",
    "publish",
    "Publish project",
    [
      "team:teams"
    ]
  ]
]);

export default function AppScreen() {
  return <Workbench name="Showcase" tone="#403c86" layout="studio">
    <><a href="/api/showcase">Open public showcase JSON</a>{desk}</>
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
