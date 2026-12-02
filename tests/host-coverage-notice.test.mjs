import {test} from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createServer} from 'vite';
import {emptyProfile} from '../src/profile.mjs';
import {defaultHeroes} from '../src/data/roster.mjs';
import {calculate,accountEffects} from '../src/calculator.mjs';
import {compareHosts} from '../src/host-comparison.mjs';
import {presentationResults} from '../src/calculation-payload.mjs';
const entered=()=>{
 const p=emptyProfile();p.heroes=defaultHeroes().filter(h=>['Zoe','Petra','Yang','Wee & Woo','Ava','Amane','Yeonwoo','Chenko'].includes(h.name)).map(h=>({...h,owned:true,included:true,widget:10}));
 Object.assign(p.heroes.find(h=>h.name==='Petra'),{starStep:31,widget:3});
 Object.assign(p.heroes.find(h=>h.name==='Ava'),{stars:3,starStep:23,starStepSource:'user-confirmed',widget:4,skillLevels:{1:4,2:4,3:4},skillLevelSource:{1:'user-confirmed',2:'user-confirmed',3:'user-confirmed'}});
 return p;
};

test('Ava combat gaps remain visible alongside a supported trio and survive worker serialization',()=>{
 const p=entered(),before=structuredClone(p),hosting=calculate(p,'hosting');assert.equal(hosting.team.length,3);
 const gap=hosting.modelGaps.find(g=>g.name==='Ava');assert.ok(gap);assert.ok(gap.reasons.some(r=>r.includes('Dissolution')));assert.ok(gap.reasons.some(r=>r.includes('Chiaroscuro')));
 assert.ok(!hosting.team.some(e=>e.hero.name==='Ava'));
 const payload=presentationResults({hosting,joining:{plan:null},upgrades:{gearSteps:[]}});assert.deepEqual(payload.hosting.modelGaps.find(g=>g.name==='Ava'),gap);
 assert.deepEqual(structuredClone(payload).hosting.modelGaps,payload.hosting.modelGaps);assert.deepEqual(p,before);
});

test('coverage warnings respect exclusions and actual active mechanics instead of blocking by hero name',()=>{
 const p=entered(),ava=p.heroes.find(h=>h.name==='Ava');ava.marchAvailable=false;
 assert.ok(!compareHosts(p,accountEffects(p)).gaps.some(g=>g.name==='Ava'));
 ava.marchAvailable=true;ava.skillLevels={1:0,2:0,3:4};ava.skillLevelSource={1:'user-confirmed',2:'user-confirmed',3:'user-confirmed'};
 assert.ok(!compareHosts(p,accountEffects(p)).gaps.some(g=>g.name==='Ava'));
 p.heroes.push({...defaultHeroes().find(h=>h.name==='Luna'),owned:true,included:true,starStep:null});
 assert.ok(!compareHosts(p,accountEffects(p)).gaps.some(g=>g.name==='Luna'));
});

test('Results names Ava visibly as unranked and does not claim the supported trio is the best overall team',async t=>{
 const vite=await createServer({server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});t.after(()=>vite.close());
 const {App}=await vite.ssrLoadModule('/src/main.jsx');const html=renderToStaticMarkup(React.createElement(App,{initialProfile:entered(),initialTab:'Home'}));
 const notice=html.match(/<div class="host-comparison-limitations"[\s\S]*?<\/div>/)?.[0];assert.ok(notice);
 assert.match(notice,/Limited comparison: Ava/);assert.match(notice,/does not establish your best overall team/);assert.match(notice,/Dissolution/);assert.match(notice,/Chiaroscuro/);assert.ok(html.includes('home-hero-grid'));
});
