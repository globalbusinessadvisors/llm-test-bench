import {readFileSync,writeFileSync,mkdtempSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {spawnSync} from 'node:child_process';
const root=resolve(process.argv[2]);
const contract=JSON.parse(readFileSync(new URL('./rust-model-spec-contract.json',import.meta.url)));
const source=readFileSync(join(root,'cli/src/commands/compare.rs'),'utf8');
const start=source.indexOf('fn parse_model_specs('),end=source.indexOf('\nasync fn run_single_comparison(',start);
if(start<0||end<0)throw Error('Production parser extraction failed');
const native=source.slice(start,end);
const cases=[...contract.holdout,...contract.anchor];
const rustString=s=>JSON.stringify(s).replace(/\\u([0-9a-fA-F]{4})/g,'\\u{$1}');
const checks=cases.map(([input,expected])=>expected
  ?`parse_model_specs(&vec![${rustString(input)}.to_string()]).map(|v|v==vec![(${rustString(expected[0])}.to_string(),${rustString(expected[1])}.to_string())]).unwrap_or(false)`
  :`parse_model_specs(&vec![${rustString(input)}.to_string()]).is_err()`);
const dir=mkdtempSync(join(tmpdir(),'testbench-rust-probe-'));mkdirSync(join(dir,'src'));
writeFileSync(join(dir,'Cargo.toml'),'[package]\nname="testbench-real-parser-probe"\nversion="0.0.0"\nedition="2021"\n[dependencies]\nanyhow="=1.0.100"\n');
writeFileSync(join(dir,'src/main.rs'),'use anyhow::Result;\n'+native+'\nfn main(){let results=vec!['+checks.join(',')+'];println!("{:?}",results);}\n');
const run=args=>{const r=spawnSync('cargo',[...args,'--manifest-path',join(dir,'Cargo.toml')],{encoding:'utf8',timeout:30000,maxBuffer:3000000});if(r.status!==0)throw Error(JSON.stringify({args,status:r.status,error:r.error?.message,stderr:r.stderr}));return r;};
const fetch=process.argv.includes('--fetch');
run(['generate-lockfile',...(fetch?[]:['--offline'])]);
const lock=readFileSync(join(dir,'Cargo.lock'),'utf8');
if(!lock.includes('a23eb6b1614318a8071c9b2521f36b424b2c83db5eb3a0fead4a6c0809af6e61'))throw Error('Pinned anyhow checksum missing');
if(fetch)run(['fetch','--locked']);
const r=run(['run','--locked','--offline','--quiet']);
const bits=JSON.parse(r.stdout.trim());
console.log(JSON.stringify({holdout:bits.slice(0,contract.holdout.length),anchor:bits.slice(contract.holdout.length),nativeSource:native,scope:contract.scope}));
