import {test} from 'node:test';
import assert from 'node:assert/strict';
import {selectCurrentPlan} from '../src/joint-plan.mjs';

test('large legal comparison sets select the same maximum without exceeding browser argument limits',()=>{
 const options=Array.from({length:150000},(_,i)=>({key:String(i),host:{bear:{modeledDamage:i+1}},leaders:[],metrics:{unknownSignature:'',joinDimensions:{}}}));
 // Unsupported higher scores must retain their exclusion from the supported pool.
 const unsupported={key:'unsupported',host:{bear:{modeledDamage:1e9}},leaders:[],metrics:{unknownSignature:'unmapped skill',joinDimensions:{}}};
 const before=options.length,selected=selectCurrentPlan([...options,unsupported]);
 assert.equal(selected,options.at(-1));assert.equal(selected.hostObjective,150000);assert.equal(options.length,before);
});
