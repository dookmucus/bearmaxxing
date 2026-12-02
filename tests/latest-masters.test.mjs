import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyProfile} from '../src/profile.mjs';
import {migrateProfile} from '../src/data/roster.mjs';
import {MASTER_SKILLS,masterEffects,masterInputDetails,masterRequiresSquadInput} from '../src/master-effects.mjs';
import {accountEffects} from '../src/calculator.mjs';

const specs=[['Olander','lethality'],['Catherine','attack']];
test('latest Masters use entered squad stats once, independent of Level, event skills, rewards and legacy totals',()=>{
 const p=emptyProfile(),base=accountEffects(p);
 for(const [name,stat] of specs){
  const master=p.masters.find(m=>m.name===name);assert.ok(master);assert.ok(masterRequiresSquadInput(name));assert.deepEqual(MASTER_SKILLS[name].skills,[]);
  Object.assign(master,{squadBonus:'14.40',talentLevel:11,skillLevels:{1:10,2:10,3:20,4:20},attack:999,lethality:999});
  for(const level of [1,50,100,null]){
   master.affinityLevel=level;const effect=masterEffects(master);
   assert.equal(effect[stat],14.4);assert.equal(effect[stat==='attack'?'lethality':'attack'],0);
   assert.equal(effect.deploy,0);assert.equal(effect.rally,0);assert.equal(effect.personalPoints,0);assert.deepEqual(masterInputDetails(master).skills,[]);
  }
 }
 const after=accountEffects(p);assert.equal(after.attack-base.attack,14.4);assert.equal(after.lethality-base.lethality,14.4);
});

test('adding latest Masters preserves prior bonuses and saved IDs, decimal text, skills, research and levels',()=>{
 const p=emptyProfile();p.masters=p.masters.filter(m=>!specs.some(([name])=>name===m.name));
 p.masters.find(m=>m.name==='Aena').squadBonus='4.580';
 const baseline=accountEffects(p),added=migrateProfile(p);
 assert.equal(added.masters.length,10);assert.equal(accountEffects(added).attack,baseline.attack);assert.equal(accountEffects(added).lethality,baseline.lethality);
 for(const [name,stat] of specs){
  const master=added.masters.find(m=>m.name===name);assert.equal(master.squadBonus,0);assert.equal(masterEffects({...master,affinityLevel:100})[stat],0);
  Object.assign(master,{id:`saved-${name}`,affinityLevel:26,squadBonus:'14.400',talentLevel:7,skillLevels:{2:3},specialResearchProgress:40});
 }
 const saved=migrateProfile(JSON.parse(JSON.stringify(added)));
 assert.equal(saved.masters.length,10);assert.equal(saved.masters.find(m=>m.name==='Aena').squadBonus,'4.580');
 for(const [name] of specs){const master=saved.masters.find(m=>m.name===name);assert.equal(master.id,`saved-${name}`);assert.equal(master.affinityLevel,26);assert.equal(master.squadBonus,'14.400');assert.equal(master.skillLevels[2],3);assert.equal(master.specialResearchProgress,40);}
 assert.deepEqual(migrateProfile(saved),saved);
});

test('unentered or invalid latest Master percentages do not acquire fabricated level-based bonuses',()=>{
 for(const [name,stat] of specs){
  const master={name,affinityLevel:100};assert.equal(masterEffects(master)[stat],0);
  for(const value of ['',null,'invalid','-1']){const effect=masterEffects({...master,squadBonus:value});assert.equal(effect[stat],0);assert.ok(effect.unsupported.some(issue=>issue.includes('squad bonus')));}
 }
});
