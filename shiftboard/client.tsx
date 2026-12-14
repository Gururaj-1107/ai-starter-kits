import React from 'react';
import {createRoot} from 'react-dom/client';
import {Board} from '../local-workspace/board';
import {call} from '../local-workspace/client';
import {spec} from './spec';
createRoot(document.getElementById('root')!).render(<Board spec={spec} request={(path,body)=>call(path,body?'POST':'GET',body)}/>);
