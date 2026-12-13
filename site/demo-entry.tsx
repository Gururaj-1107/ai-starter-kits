import React, { type ComponentProps } from 'react';
import { createRoot } from 'react-dom/client';
import { LiveDemo } from './live-demo';

const root = document.getElementById('root')!;
const starter = root.dataset.starter as ComponentProps<typeof LiveDemo>['starter'];
createRoot(root).render(<LiveDemo starter={starter} configuration={starter + '-docker-auth'} />);
