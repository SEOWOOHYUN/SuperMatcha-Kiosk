import {execFileSync, spawnSync} from 'node:child_process';
import {writeFileSync, mkdirSync} from 'node:fs';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import cases from './unit/cases.mjs';
const mode=process.argv[2]||'unit';
const commit=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const dirty=!!execFileSync('git',['status','--porcelain','--untracked-files=no'],{encoding:'utf8'}).trim();
const result={startedAt:new Date().toISOString(),commit,dirty,environment:{node:process.version,platform:os.platform(),release:os.release(),arch:os.arch()},provenance:'New QA reconstruction; not historical round1/round2',cases:[]};
if(mode==='unit') {
 const dev=spawnSync(process.execPath,['--test','tests/cart.test.js','tests/focus.test.js','tests/menu.test.js','tests/payment.test.js','tests/rewards.test.js','tests/redemption.test.js','tests/build.test.js'],{encoding:'utf8'});
 result.developmentTests={status:dev.status===0?'Pass':'Fail',output:dev.stdout+dev.stderr};
 for(const c of cases.filter(c=>!process.env.QA_CASES || process.env.QA_CASES.split(',').includes(c.id))){try{await c.run();result.cases.push({id:c.id,bug:c.bug,expected:c.expected,actual:'All stated assertions satisfied',status:'Pass'});}catch(e){result.cases.push({id:c.id,bug:c.bug,expected:c.expected,actual:e.stack,status:'Fail'});}}
} else if(mode==='system') {
 const {run}=await import('./system/cases.mjs'); await run(result);
} else throw Error('Use unit or system');
result.finishedAt=new Date().toISOString();
result.summary=Object.fromEntries(['Pass','Fail','Blocked'].map(s=>[s,result.cases.filter(c=>c.status===s).length]));
mkdirSync('qa/results',{recursive:true});
result.filter=process.env.QA_CASES||null;
result.buildSha256=createHash('sha256').update(readFileSync('kiosk.html')).digest('hex');
const path=`qa/results/${mode}-${commit.slice(0,7)}${dirty?'-working':''}-${result.startedAt.replace(/[:.]/g,'-')}.json`;
writeFileSync(path,JSON.stringify(result,null,2)+'\n');console.log(path,result.summary);
if(result.summary.Fail||result.developmentTests?.status==='Fail')process.exitCode=1;
