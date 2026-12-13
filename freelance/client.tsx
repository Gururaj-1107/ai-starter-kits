import {mount} from '../ops/studio';
mount('Freelance Client Workspace',[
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
