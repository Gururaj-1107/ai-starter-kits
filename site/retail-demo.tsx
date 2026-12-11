import React from 'react';
import { createRoot } from 'react-dom/client';
import { Retail } from '../retail/workspace';
import { DemoShell } from './demo-shell';
import { createRetailDemo } from './retail-demo-data';

createRoot(document.getElementById('root')!).render(
  <DemoShell title="Retail E-commerce" configuration="retail-docker-auth"
    description="Shop the sample catalog and fulfill orders from the merchant desk." Desk={Retail} createDemo={createRetailDemo}
    storefrontRole="shopper"
    personas={[
      { role: 'shopper', label: 'Shopper', hint: 'Add a Canvas Market Tote and enter a sample delivery address at checkout.' },
      { role: 'merchant', label: 'Merchant', hint: 'Find the order you placed, then pack it and enter a sample tracking reference.' },
    ]} />,
);
