import {mount} from '../ops/studio';
mount('Research Collaboration Workspace',[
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
