import {mount} from '../ops/studio';
mount('Hackathon Submission Hub',[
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
const link=document.createElement('a');
link.href='/api/showcase';link.textContent='Open public showcase JSON';
document.body.append(link);
