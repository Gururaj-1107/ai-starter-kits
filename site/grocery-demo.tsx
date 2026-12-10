import React from 'react';
import { createRoot } from 'react-dom/client';
import { Grocery } from '../grocery/workspace';
import { createGroceryDemo } from './grocery-demo-data';
import { DemoShell } from './demo-shell';
import type { User } from '../ops/client';
import './grocery-demo-photos.css';

const samplePhotos: Record<string, string | undefined> = { 'ORG-APL': 'apples', 'GRK-YOG': 'yogurt', 'OAT-MLK': 'oat', 'WHL-BRN': 'bread' };

function GroceryDemo({ user }: { user: User }) {
  return <Grocery user={user} renderProductPhoto={(sku) =>
    samplePhotos[sku] && <span className={`demo-grocery-photo demo-grocery-photo-${samplePhotos[sku]}`} aria-hidden="true" />} />;
}

createRoot(document.getElementById('root')!).render(
  <DemoShell title="Grocery Management System" configuration="grocery-docker-auth"
    description="Try the live workspace with sample inventory, orders, and receipts." Desk={GroceryDemo} createDemo={createGroceryDemo}
    personas={[
      { role: 'manager', label: 'Manager', hint: 'Try receiving apples from North Market Produce in Purchasing.' },
      { role: 'cashier', label: 'Cashier', hint: 'Browse by department or scan barcode 012345670012 for Greek Yogurt.' },
    ]} />,
);
