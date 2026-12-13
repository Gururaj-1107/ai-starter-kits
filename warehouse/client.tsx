import {mount} from '../ops/studio';
mount('Warehouse Management System',[
  [
    "manager",
    "receive",
    "Receive stock",
    [
      "sku",
      "location",
      "units:number"
    ]
  ],
  [
    "operator",
    "transfer",
    "Move stock",
    [
      "source:stock",
      "destination",
      "units:number"
    ]
  ],
  [
    "manager",
    "count",
    "Reconcile count",
    [
      "source:stock",
      "counted:number"
    ]
  ]
]);
