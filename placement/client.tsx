import {mount} from '../ops/studio';
mount('Campus Placement Portal',[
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
