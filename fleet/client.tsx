import {mount} from '../ops/studio';
mount('Vehicle Fleet Management',[
  [
    "dispatcher",
    "assign",
    "Assign vehicle",
    [
      "title:text:Registration",
      "driver:text:Driver account ID"
    ]
  ],
  [
    "driver",
    "trip",
    "Log trip",
    [
      "vehicle:vehicles",
      "km:number:Distance in km",
      "fuel:number:Fuel in liters"
    ]
  ],
  [
    "dispatcher",
    "service",
    "Schedule service",
    [
      "vehicle:vehicles",
      "target:number:Service at km"
    ]
  ]
]);
