import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const [baseline,candidate,tools,output]=process.argv.slice(2).map(p=>resolve(p));
const fw=await import(resolve(tools,'node_modules/@metaharness/flywheel/dist/index.js'));
const rev=root=>{const p=spawnSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'});if(p.status!==0)throw Error(p.stderr);return p.stdout.trim();};
const old=rev(baseline),head=rev(candidate);
const probe=resolve(candidate,'scripts/probe-rust-model-specs.mjs');
const gates=JSON.parse(readFileSync(new URL('./rust-model-spec-gates.json',import.meta.url)));
const observations=[],trials=[];
function run(root){const start=performance.now(),p=spawnSync(process.execPath,[probe,root],{cwd:root,encoding:'utf8',timeout:35000,maxBuffer:3000000});if(p.status!==0)throw Error(p.stderr||'Native Rust probe failed');const r=JSON.parse(p.stdout);if(r.holdout.length!==7||r.anchor.length!==8)throw Error('Frozen suite changed');return {...r,ms:performance.now()-start};}
for(let i=0;i<5;i++)for(const root of i%2?[candidate,baseline]:[baseline,candidate])trials.push({trial:i,revision:rev(root),...run(root)});
const parent=readFileSync(resolve(baseline,'cli/src/commands/compare.rs'),'utf8');
const result=await fw.runFlywheelGenerations({rootPolicy:{revision:old},mutationTargets:['revision'],maxGenerations:1,
 holdout:{id:'native-rust-holdout',items:Array.from({length:7},(_,i)=>i)},anchor:{id:'native-rust-anchor',items:Array.from({length:8},(_,i)=>i)},
 proposer:async()=>({value:head,summary:'Preserve model namespace/tags and reject malformed segments',inverse:{path:'cli/src/commands/compare.rs',parentBytes:parent,hash:createHash('sha256').update(parent).digest('hex')}}),
 evaluator:async(policy,suite)=>{const r=run(policy.revision===old?baseline:candidate);observations.push({revision:policy.revision,suite:suite.id,...r});const bits=suite.id==='native-rust-holdout'?r.holdout:r.anchor;return {primary:bits.filter(Boolean).length/bits.length,noopRate:0,costPerWin:0,regressed:!r.anchor.every(Boolean)||!Object.values(gates.required).every(v=>v===true)};},
 signer:fw.makeSigner(),promotionRule:fw.meetsPromotionRule,dataSource:'LIVE',now:g=>`2026-11-04-generation-${g}`});
const replay=fw.verifyReplayBundle(result.replayBundle,{pinnedGateFingerprint:fw.gateFingerprint(fw.meetsPromotionRule),promotionRule:fw.meetsPromotionRule});
const benchmark=Object.fromEntries([old,head].map(revision=>{const rows=trials.filter(x=>x.revision===revision);return[revision,{medianMs:rows.map(x=>x.ms).sort((a,b)=>a-b)[2],holdouts:rows.flatMap(x=>x.holdout).filter(Boolean).length,anchors:rows.flatMap(x=>x.anchor).filter(Boolean).length}]}));
writeFileSync(output,JSON.stringify({scope:'Real production Rust parser compiled with real pinned anyhow; not full CLI, inference or throughput. Neutral cost axes are unmeasured. Full acceptance fail-closed.',gates,old,head,observations,trials,benchmark,replay,bundle:result.replayBundle},null,2)+'\n');
console.log(JSON.stringify({benchmark,replay,verifiedImprovements:result.replayBundle.verified_improvements}));if(!replay.pass)process.exitCode=1;
