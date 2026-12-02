import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultHeroes,migrateProfile} from '../src/data/roster.mjs';
import {emptyProfile,mergeApi} from '../src/profile.mjs';
import {heroContributions,heroProgression} from '../src/hero-effects.mjs';
import {heroBearEffects,joiningBearComparison} from '../src/bear-comparison.mjs';
import {joiningRole} from '../src/hero-roles.mjs';
import {skillInfo,widgetInfo} from '../src/hero-tooltips.mjs';
import {heroFieldGuidance} from '../src/player-guidance.mjs';
import {setCommonSkillLevel} from '../src/hero-skills-control.mjs';
import {accountEffects} from '../src/calculator.mjs';
import {optimizeMarchPlan} from '../src/joint-plan.mjs';
import {evaluateHostTrio} from '../src/host-comparison.mjs';
const hero=name=>({...defaultHeroes().find(h=>h.name===name),owned:true,included:true});
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,`${a} != ${b}`);

test('Gen 7 uses explicit star and widget checkpoints independently of hero level and displayed totals',()=>{
 for(const name of ['Charles','Ava','Wee & Woo']){
  const data=heroProgression(name),h=hero(name);
  assert.equal(data.starAttack.length,32);assert.equal(data.starAttack[1],82.06);assert.equal(data.starAttack[25],451);assert.equal(data.starAttack[31],650.52);
  assert.equal(data.widgetLethality[1],16.05);assert.equal(data.widgetLethality[10],160.5);assert.equal(data.referenceEvidence.inGameVerified,false);
  const c=heroContributions({...h,starStep:25,widget:10,level:1,attack:9999,lethality:9999});
  assert.equal(c.inherentAttack,451);assert.equal(c.widgetLethality,160.5);assert.ok(c.uncertain.some(s=>s.includes('displayed hero')));
  assert.equal(heroContributions({...h,starStep:null}).inherentAttack,null);
  assert.equal(heroContributions({...h,widget:11}).widgetLethality,null);
 }
});

test('Artillerymen supplies two whole-squad effects from the same first skill, with both shown in its tooltip',()=>{
 const h=hero('Wee & Woo'),c=heroContributions(h),bear=heroBearEffects(h,'joining');
 assert.equal(c.sharedAttack,15);assert.equal(c.sharedLethality,10);
 assert.deepEqual(bear.effects.map(e=>[e.family,e.value]),[['102',15],['101',10]]);assert.deepEqual(bear.gaps,[]);
 const text=skillInfo(h,null,1);assert.match(text,/15%.*shared Attack/);assert.match(text,/10%.*shared Lethality/);
 const guidance=heroFieldGuidance(h,'skills',{hosting:{team:[]},joining:{plan:{marches:[]}}});assert.match(guidance,/15%.*shared Attack/);assert.match(guidance,/10%.*shared Lethality/);
 const role=joiningRole(h);assert.equal(role.rejection,null);assert.deepEqual(role.effects.map(e=>[e.stat,e.value]),[['attack',15],['lethality',10]]);
 const lower=joiningRole(setCommonSkillLevel({...h,starStep:19},4));assert.deepEqual(lower.effects.map(e=>e.value),[12,8]);
});

test('joining Wee & Woo offers exclude later skills, widgets, inherent stats, and hero level',()=>{
 const h=hero('Wee & Woo'),before=joiningBearComparison(joiningRole(h));
 const changed={...h,level:1,widget:10,starStep:25,skillLevels:{1:5,2:0,3:0},skillLevelSource:{1:'user-confirmed',2:'user-confirmed',3:'user-confirmed'}};
 const after=joiningBearComparison(joiningRole(changed));assert.deepEqual(before.dimensions,after.dimensions);assert.deepEqual(before.missing,[]);
 assert.equal(before.effects.length,2);assert.ok(before.effects.every(e=>e.skill===1&&e.scope==='all'));
});

test('Wee & Woo target and probability tables do not conflate Infantry with Archer or proc chance with damage',()=>{
 const h=hero('Wee & Woo'),effects=heroBearEffects(h).effects;
 assert.equal(effects.find(e=>e.skill===2).value,25);assert.equal(effects.find(e=>e.skill===2).target,'infantry');
 assert.equal(effects.find(e=>e.skill===2).otherTarget.values[5],30);
 for(const level of [1,2,3,4,5]){
  const effect=heroBearEffects(setCommonSkillLevel(h,level)).effects.find(e=>e.skill===3);
  assert.equal(effect.value,50);close(effect.probabilityByLevel[level],level/10);
 }
 assert.ok(effects.find(e=>e.skill===3).unresolved.length);
});

test('defender widgets never become rally bonuses while ordinary widget Lethality remains class-local',()=>{
 for(const name of ['Charles','Wee & Woo']){
  const h={...hero(name),widget:10},c=heroContributions(h);
  assert.equal(c.widgetLethality,160.5);assert.equal(c.widgetRallyAttack,0);assert.equal(c.widgetRallyLethality,0);
  assert.equal(c.effectStatuses.find(e=>e.id==='widgetSkill').status,'irrelevant');
  assert.match(widgetInfo(h,c),/160.5%/);assert.doesNotMatch(widgetInfo(h,c),/15%/);
 }
 const h=hero('Ava');
 for(const [widget,value] of [[0,0],[1,0],[2,5],[3,5],[4,7.5],[6,10],[8,12.5],[10,15]])assert.equal(heroContributions({...h,widget}).widgetRallyLethality,value);
});

test('Charles has no offensive first skill and Ava keeps known magnitudes with unresolved Bear mechanics',()=>{
 const charles=hero('Charles');assert.match(joiningRole(charles).rejection,/Lethality reduction/);assert.deepEqual(heroBearEffects(charles).effects,[]);
 const ava=hero('Ava'),c=heroContributions(ava),b=heroBearEffects(ava);
 assert.equal(c.sharedLethality,25);assert.equal(c.unresolvedOffensive.find(e=>e.name==='Dissolution').value,25);
 assert.equal(c.unresolvedOffensive.find(e=>e.name==='Chiaroscuro').value,50);
 assert.equal(b.effects.find(e=>e.skill===2).durationTurns,2);assert.ok(b.gaps.some(s=>s.includes('Defense reduction')));assert.ok(b.gaps.some(s=>s.includes('Two-turn')));
 assert.match(joiningRole(ava).rejection,/Defense reduction conversion/);assert.equal(joiningRole(ava).unresolvedEffects[0].value,25);
 const p=emptyProfile();p.heroes=[charles,ava,hero('Wee & Woo')];
 const comparison=evaluateHostTrio(p,p.heroes,accountEffects(p));assert.ok(comparison);assert.equal(comparison.bear.modeledDamage,null);
 assert.equal(optimizeMarchPlan(p,accountEffects(p)).canRecommend,false);
});

test('a Gen 7 roster can produce a supported host and three separate joins with conserved heroes, gear and troops',()=>{
 const p=emptyProfile();p.heroes=['Charles','Petra','Yang','Wee & Woo','Amane','Chenko','Ava','Alcar','Gordon','Diana'].map(hero);
 const before=JSON.stringify(p),result=optimizeMarchPlan(p,accountEffects(p));assert.ok(result.canRecommend);
 const assignment=result.selected.assignment,all=[...assignment.host,...assignment.joins.flatMap(r=>r.heroes)].filter(Boolean),ids=all.map(h=>h.canonicalHeroId??h.id);
 assert.equal(new Set(ids).size,ids.length);assert.equal(assignment.host.length,3);assert.equal(assignment.joins.length,3);
 assert.ok(all.some(h=>h.name==='Wee & Woo'));assert.ok(!result.selected.host.team.some(e=>e.hero.name==='Ava'));
 const gear=result.selected.host.team.flatMap(e=>e.gear.map(g=>g.id));assert.equal(new Set(gear).size,gear.length);assert.equal(JSON.stringify(p),before);
});

test('Gen 7 migration and partial imports preserve exact saved development and exclusions without auto-owning heroes',()=>{
 assert.deepEqual(migrateProfile(emptyProfile()).heroes,[]);
 const p=emptyProfile(),h={...hero('Wee & Woo'),starStep:26,starStepSource:'user-confirmed',widget:4,included:false,marchAvailable:false,skillLevels:{1:3,2:2,3:0},skillLevelSource:{1:'user-confirmed',2:'imported',3:'user-confirmed'}};
 p.heroes=[h];const restored=migrateProfile(p);assert.equal(restored.heroes.length,1);assert.equal(restored.heroes[0].starStep,26);assert.deepEqual(restored.heroes[0].skillLevels,h.skillLevels);
 const imported=mergeApi(restored,{player:{heroes:[{id:77,name:'Wee & Woo',level:75,stars:5,gear:[]}]}});
 assert.equal(imported.heroes.length,1);assert.equal(imported.heroes[0].marchAvailable,false);assert.equal(imported.heroes[0].widget,4);assert.deepEqual(imported.heroes[0].skillLevels,h.skillLevels);
 assert.equal(heroContributions({...h,starStep:13}).comparisonReady,false);
});
