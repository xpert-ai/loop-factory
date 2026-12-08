import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, writeFile, readFile, rm, stat, mkdir, copyFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { codexScript, loginScript } from '../dist/config.js'

test('one login supplies separate executions through private files without another login', async () => {
  const root = await mkdtemp(join(tmpdir(), 'loopfactory-launcher-test-')), homes = []
  try {
    const cli = join(root, 'fixture-cli.mjs'), capture = join(root, 'calls.jsonl')
    await writeFile(cli, `#!/usr/bin/env node
import {appendFileSync,writeFileSync,existsSync} from 'node:fs';
const call={args:process.argv.slice(2),home:process.env.HOME,codexHome:process.env.CODEX_HOME,tmp:process.env.TMPDIR};
appendFileSync(process.env.LOOPFACTORY_TEST_CAPTURE,JSON.stringify(call)+'\\n');
if(call.args[0]==='login')writeFileSync(call.codexHome+'/auth.json','{"tokens":{"access_token":"fixture","refresh_token":"fixture-refresh"}}');
else if(!existsSync(call.codexHome+'/auth.json'))process.exitCode=2;
`, { mode: 0o700 })
    const login = join(root, 'login-private');await mkdir(login,{mode:0o700})
    const env={ ...process.env, LOOPFACTORY_TEST_CAPTURE: capture }
    await promisify(execFile)('bash',['-c',loginScript,'loopfactory-login',cli,login],{env})
    const prompt = 'Literal prompt with $(exit 99), `exit 99`, quotes and\nnewlines.'
    const task = join(root,'task.md');await writeFile(task,prompt)
    for(const number of [1,2]){
      const attachment=join(root,'task-'+number);await mkdir(join(attachment,'codex'),{recursive:true,mode:0o700})
      await copyFile(join(login,'codex/auth.json'),join(attachment,'codex/auth.json'))
      await promisify(execFile)('bash',['-c',codexScript,'loopfactory',cli,'fixture-model',task,root,attachment],{env})
    }
    const calls=(await readFile(capture,'utf8')).trim().split('\n').map(JSON.parse)
    homes.push(...calls.map(call=>call.home))
    assert.equal(calls.length,3)
    assert.deepEqual(calls[0].args,['login','--device-auth'])
    assert.equal(new Set(homes).size,3)
    for(const [index,call] of calls.entries()){
      assert.equal(call.codexHome,join(index===0?login:join(root,'task-'+index),'codex'))
      assert.equal(call.tmp,join(call.home,'tmp'))
      assert.ok(!call.codexHome.startsWith(call.tmp))
      for(const directory of [call.home,call.codexHome,call.tmp])assert.equal((await stat(directory)).mode&0o777,0o700)
      if(index>0){assert.equal(call.args[0],'exec');assert.equal(call.args.at(-1),prompt)}
    }
    assert.ok(!JSON.stringify(calls).includes('fixture-refresh'))
  }finally{
    if(!homes.length)try{homes.push(...(await readFile(join(root,'calls.jsonl'),'utf8')).trim().split('\n').map(line=>JSON.parse(line).home))}catch{}
    for(const home of homes)await rm(home,{recursive:true,force:true})
    await rm(root,{recursive:true,force:true})
  }
})
