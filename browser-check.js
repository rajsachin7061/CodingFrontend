export * from './src/browserCompiler.js';
import {createElement as h} from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import Main from './src/Components/CodeCompiler.jsx';
import Landing from './src/Components/LandingPage/Compiler.jsx';
const root = createRoot(document.body.appendChild(document.createElement('div')));
export function show(main) {root.render(h(MemoryRouter,null,h(main ? Main : Landing,{theme:'light',user:{name:'Student'}})));}
