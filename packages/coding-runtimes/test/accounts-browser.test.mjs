// Uses the generated production iframe bundle; no credentials or browser storage are read.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const channel = 'xpertai.remote_component'
const local = { descriptor:{id:'local.codex',contractVersion:1,label:{en_US:'LoopFactory account',zh_Hans:'LoopFactory 账号',zh_Hant:'LoopFactory 帳號'},
  agent:'codex',sourceId:'local',runtime:{provider:'fixture',reference:'fixture'},handoff:{schema:'loopfactory.files',version:1}},
  status:{state:'signed_out',management:{provider:'loopfactory_runtimes.accounts',viewKey:'loopfactory_runtimes.accounts__accounts'}} }
const external = { descriptor:{...local.descriptor,id:'unseen.extension',agent:'new-cli',sourceId:'unseen',label:{en_US:'External account',zh_Hans:'外部账号'}},
  status:{state:'ready',identity:'Synthetic identity',management:{provider:'fixture.accounts',viewKey:'fixture.accounts__manage',selectionId:'existing'}} }
const bundle = new URL('../dist/remote-components/accounts/',import.meta.url)
const js = await readFile(new URL('app.js',bundle)), css = await readFile(new URL('app.css',bundle))

test('production account iframe restores navigation, saves privately, delegates an unseen source and rejects stale results',async t=>{
  const server=createServer((req,res)=>{
    if(req.url==='/app.js'){res.setHeader('content-type','text/javascript');return res.end(js)}
    if(req.url==='/app.css'){res.setHeader('content-type','text/css');return res.end(css)}
    res.setHeader('content-type','text/html')
    res.end(req.url==='/frame'?'<html><head><link rel="stylesheet" href="/app.css"></head><body><div id="root"></div><script src="/app.js"></script></body></html>':
      '<html><body style="margin:0"><iframe title="Accounts" src="/frame" style="border:0;width:100vw;height:100vh"></iframe></body></html>')
  })
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const browser=await chromium.launch({channel:'chrome',headless:true})
  t.after(async()=>{await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve))})
  const page=await browser.newPage({viewport:{width:1100,height:720}}),errors=[]
  page.setDefaultTimeout(10000)
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(({channel,local,external})=>{
    for(const name of ['localStorage','sessionStorage'])Object.defineProperty(window,name,{get(){throw new DOMException('Blocked','SecurityError')}})
    if(window!==window.top)return
    window.fixture={local,external,state:'signed_out',revision:1,accountId:'f1b8a6a3-21a1-40cf-90fd-393c6eb6e25d',selection:undefined,commands:[],actions:[],scopeRevision:1,hold:false,pending:null}
    const f=window.fixture
    const claude={...local,status:{...local.status,state:'unavailable',reason:'claude_runtime_disabled'},descriptor:{...local.descriptor,id:'local.claude',agent:'claude',
      label:{en_US:'Claude Code API key',zh_Hans:'Claude Code API Key',zh_Hant:'Claude Code API 金鑰'}}}
    f.accounts=[{id:f.accountId,label:'Personal',state:'signed_out',revision:1,method:'api_key',inUse:false}]
    f.defaultAccountId=f.accountId;f.defaultRevision=1
    const post=(target,message)=>target.postMessage({channel,protocolVersion:1,instanceId:'fixture',scopeRevision:f.scopeRevision,...message},'*')
    f.init=(query={},locale='zh-Hans')=>post(document.querySelector('iframe').contentWindow,{type:'init',locale,manifest:{key:'loopfactory_runtimes.accounts__accounts'},
      theme:{mode:f.dark?'dark':'light'},initialQuery:query})
    window.addEventListener('message',event=>{
      const m=event.data
      if(m?.channel!==channel||event.source!==document.querySelector('iframe').contentWindow)return
      if(m.type==='ready'){f.init({selectionId:f.selection});return}
      const respond=(type,data)=>post(event.source,{type,requestId:m.requestId,data})
      if(m.type==='requestData'){
        const selected=[f.local,claude,f.external].find(s=>s.descriptor.id===m.query.selectionId)??(!m.query.selectionId?f.local:null)
        if(selected===claude){
          const row={id:'640d011f-829f-48e9-9263-d380703e3095',label:'Claude QA',state:'signed_out',method:'api_key',inUse:false,isDefault:true}
          respond('data',{items:[f.local,claude,f.external],meta:{page:1,pageSize:20,total:3,selected,missingSelection:false,
            localManagement:{encryptionReady:true,nativeLoginReady:false},accounts:[row],defaultAccountId:row.id,defaultRevision:1,
            missingAccountSelection:false,account:{...row,revision:1,agent:'claude',identity:null,encryptionReady:true,
              nativeLoginReady:false,executionReady:false,executionReason:'fixture'}}})
          return
        }
        const current=f.accounts.find(a=>a.id===(m.query.parameters?.accountId??f.defaultAccountId))
        f.local.status.state=f.accounts.find(a=>a.id===f.defaultAccountId).state
        respond('data',{items:[f.local,claude,f.external],meta:{page:1,pageSize:20,total:3,selected,missingSelection:!!m.query.selectionId&&!selected,
          localManagement:selected===f.local?{encryptionReady:true,nativeLoginReady:false}:null,
          accounts:selected===f.local?f.accounts.map(({revision,...a})=>({...a,isDefault:a.id===f.defaultAccountId})):[],
          defaultAccountId:selected===f.local?f.defaultAccountId:null,defaultRevision:f.defaultRevision,missingAccountSelection:!current&&selected===f.local,
          account:selected===f.local&&current?{...current,isDefault:current.id===f.defaultAccountId,agent:'codex',identity:null,encryptionReady:true,nativeLoginReady:false,executionReady:false,executionReason:'fixture'}:null}})
      }
      if(m.type==='executeAction'){
        // Record only the shape, never the value of the submitted secret.
        f.actions.push({key:m.actionKey,fields:Object.keys(m.input)})
        const finish=()=>{
          if(m.actionKey==='create_account')f.accounts.push({id:m.input.accountId,label:m.input.label,state:'signed_out',revision:1,method:'api_key',inUse:false})
          else if(m.actionKey==='set_default'){f.defaultAccountId=m.input.accountId;f.defaultRevision++}
          else{const account=f.accounts.find(a=>a.id===m.input.accountId);account.state=m.actionKey==='sign_out'?'signed_out':'ready';account.revision++}
          respond('actionResult',{success:true})
        }
        if(f.hold)f.pending=finish;else finish()
      }
      if(m.type==='invokeClientCommand'){
        f.commands.push(m.payload)
        if(m.payload.viewKey==='loopfactory_runtimes.accounts__accounts')f.selection=m.payload.selectionId
        respond('clientCommandResult',{success:true})
      }
    })
  },{channel,local,external})
  await page.goto(`http://127.0.0.1:${server.address().port}`)
  const frame=page.frameLocator('iframe')
  await frame.getByRole('heading',{name:'Coding Agent 账号'}).waitFor()
  assert.equal(await frame.getByRole('button',{name:'账号登录',exact:true}).isEnabled(),false)
  await frame.getByRole('button',{name:'配置 API Key',exact:true}).click()
  await frame.getByLabel('API Key',{exact:true}).fill('synthetic-fixture-key')
  await frame.getByRole('button',{name:'保存密钥',exact:true}).click()
  await frame.getByRole('status').filter({hasText:'账号配置已保存'}).waitFor()
  assert.equal(await frame.locator('input[type=password]').count(),0)
  assert.ok(!(await frame.locator('body').textContent()).includes('synthetic-fixture-key'))
  await frame.getByRole('button',{name:'新增账号',exact:true}).click()
  await frame.getByLabel('账号名称',{exact:true}).fill('备用 Codex')
  await frame.getByRole('button',{name:'创建账号',exact:true}).click()
  await frame.getByRole('heading',{name:'备用 Codex',exact:true}).waitFor()
  assert.equal(await frame.getByRole('button',{name:'设为默认',exact:true}).isEnabled(),false)
  assert.equal(await page.evaluate(()=>window.fixture.accounts[0].state),'ready')
  await frame.getByRole('button',{name:'配置 API Key',exact:true}).click()
  await frame.getByLabel('API Key',{exact:true}).fill('synthetic-second-key')
  await frame.getByRole('button',{name:'保存密钥',exact:true}).click()
  await frame.getByRole('status').filter({hasText:'账号配置已保存'}).waitFor()
  await frame.getByRole('button',{name:'设为默认',exact:true}).click()
  await page.waitForFunction(()=>window.fixture.defaultAccountId===window.fixture.accounts[1].id)
  await frame.getByRole('button',{name:'Personal',exact:true}).click()
  await frame.getByRole('heading',{name:'Personal',exact:true}).waitFor()
  assert.equal(await frame.getByRole('button',{name:'设为默认',exact:true}).isEnabled(),true)
  assert.equal(await page.evaluate(()=>window.fixture.accounts.length),2)
  await frame.getByRole('button',{name:/Claude Code API Key/}).click()
  await frame.getByRole('heading',{name:'Claude QA',exact:true}).waitFor()
  assert.equal(await frame.getByRole('button',{name:'账号登录',exact:true}).count(),0)
  await frame.getByText('Claude Code 使用 Anthropic API Key，不支持设备登录。').waitFor()
  await frame.getByRole('button',{name:'配置 API Key',exact:true}).click()
  const keyField=frame.getByLabel('API Key',{exact:true})
  assert.equal(await keyField.getAttribute('type'),'password')
  if(process.env.LOOPFACTORY_CLAUDE_SCREENSHOT)await page.screenshot({path:process.env.LOOPFACTORY_CLAUDE_SCREENSHOT,animations:'disabled'})
  await frame.getByRole('status').filter({hasText:'Claude Code 尚未启用'}).waitFor()
  await keyField.fill('unsaved-test-value')
  for (const [locale,lang,title,source,notice,configure] of [
    ['zh_TW','zh-Hant','Coding Agent 帳號','Claude Code API 金鑰','Claude Code 尚未啟用','設定 API 金鑰'],
    ['en-US','en','Coding Agent accounts','Claude Code API key','Claude Code is disabled','Configure API key'],
    ['zh-CN','zh-Hans','Coding Agent 账号','Claude Code API Key','Claude Code 尚未启用','配置 API Key']
  ]) {
    await page.evaluate(lang=>window.fixture.init({selectionId:window.fixture.selection},lang),locale)
    await frame.getByRole('heading',{name:title,exact:true}).waitFor()
    await frame.getByRole('status').filter({hasText:notice}).waitFor()
    assert.equal(await frame.locator('html').getAttribute('lang'),lang)
    assert.equal(await frame.locator('input[type=password]').count(),0)
    assert.ok((await frame.locator('[aria-current=page]').innerText()).includes(source))
    if (lang==='zh-Hant') {
      await frame.getByText('LoopFactory 帳號',{exact:true}).waitFor()
      await frame.getByText('External account',{exact:true}).waitFor()
    }
    await frame.getByRole('heading',{name:'Claude QA',exact:true}).waitFor()
    await frame.getByRole('button',{name:configure,exact:true}).click()
    const field=frame.locator('input[type=password]')
    assert.equal(await field.inputValue(),'')
    if (process.env.LOOPFACTORY_ACCOUNTS_SCREENSHOTS)
      await page.screenshot({path:process.env.LOOPFACTORY_ACCOUNTS_SCREENSHOTS+'/'+lang+'.png',animations:'disabled'})
    await field.fill('unsaved-test-value')
  }
  await frame.getByRole('button',{name:/codex/}).click()
  await frame.getByRole('heading',{name:'codex',exact:true}).waitFor()
  assert.equal(await frame.locator('input[type=password]').count(),0)
  await frame.getByRole('button',{name:/new-cli/}).click()
  await frame.getByRole('button',{name:'打开账号管理'}).click()
  await page.waitForFunction(()=>window.fixture.commands.at(-1)?.viewKey==='fixture.accounts__manage')
  const nav=await page.evaluate(()=>window.fixture.commands.at(-1))
  assert.deepEqual(nav,{target:'workbench.view',viewKey:'fixture.accounts__manage',selectionId:'existing'})
  await page.evaluate(()=>{document.querySelector('iframe').src='/frame'})
  await frame.getByRole('heading',{name:'new-cli',exact:true}).waitFor()
  await page.setViewportSize({width:360,height:740})
  await page.evaluate(()=>{window.fixture.dark=true;window.fixture.init({selectionId:'unseen.extension'})})
  await frame.locator('html[data-theme="dark"]').waitFor()
  await frame.locator('main[aria-busy="false"]').waitFor()
  assert.equal(await frame.locator('body').evaluate(el=>el.scrollWidth<=el.clientWidth),true)
  if(process.env.LOOPFACTORY_UI_SCREENSHOT)await page.screenshot({path:process.env.LOOPFACTORY_UI_SCREENSHOT,animations:'disabled'})
  await page.evaluate(()=>window.fixture.init({selectionId:'removed.source'}))
  await frame.getByRole('status').filter({hasText:'所选扩展不可用'}).waitFor()
  await page.evaluate(()=>window.fixture.init({selectionId:'local.codex'}))
  await frame.getByRole('button',{name:'配置 API Key',exact:true}).click()
  await frame.getByLabel('API Key',{exact:true}).fill('another-synthetic-key')
  await page.evaluate(()=>{window.fixture.hold=true})
  await frame.getByRole('button',{name:'保存密钥',exact:true}).click()
  await page.waitForFunction(()=>window.fixture.pending!==null)
  await page.evaluate(()=>{window.fixture.scopeRevision++;window.fixture.init({selectionId:'unseen.extension'});window.fixture.pending()})
  await frame.getByRole('heading',{name:'new-cli',exact:true}).waitFor()
  assert.equal(await frame.getByRole('alert').count(),0)
  assert.equal(await frame.getByRole('status').filter({hasText:'账号配置已保存'}).count(),0)
  assert.deepEqual(errors,[])
})
