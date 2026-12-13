import React from 'react';
import { Grocery } from '../grocery/workspace';
import { createGroceryDemo } from './grocery-demo-data';
import { DemoShell } from './demo-shell';

import type { DemoProps } from './live-demo';

export default function GroceryDemo({ navigate, onActivity }: DemoProps) {
  return <DemoShell onActivity={onActivity} title="Grocery Management System" configuration="grocery-docker-auth" navigate={navigate}
    description="Try the live workspace with sample inventory, orders, and receipts." Desk={Grocery} createDemo={createGroceryDemo}
    storefrontRole="cashier"
    personas={[
      { role: 'cashier', label: 'Cashier', hint: 'Browse by department or scan barcode 012345670012 for Greek Yogurt.' },
      { role: 'manager', label: 'Manager', hint: 'Try receiving apples from North Market Produce in Purchasing.' },
    ]} />;
}
