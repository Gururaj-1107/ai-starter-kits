import {mount} from '../ops/studio';
mount('Apartment Society Management',[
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
