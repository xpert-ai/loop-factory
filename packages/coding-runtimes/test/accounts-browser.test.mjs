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

async function checkKeyboardHighlight(frame, input) {
  const options = frame.getByRole('option')
  const snapshot = () => options.evaluateAll(items => items.map(item => ({
    active: item.getAttribute('aria-selected') === 'true',
    checked: item.dataset.checked === 'true',
    color: getComputedStyle(item).backgroundColor
  })))
  await frame.getByRole('option',{selected:true}).waitFor()
  const before = await snapshot()
  await input.press('ArrowDown')
  const after = await snapshot()
  assert.ok(before.length > 1)
  assert.notEqual(before.findIndex(x => x.active),after.findIndex(x => x.active))
  assert.deepEqual(after.map(x => x.checked),before.map(x => x.checked))
  for (const rows of [before,after]) {
    const active = rows.filter(x => x.active)
    assert.equal(active.length,1)
    assert.ok(rows.every(x => x.active || x.color !== active[0].color),'Only the keyboard target should be highlighted')
  }
}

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
        const items=[f.local,claude,f.external,...(f.extra??[])]
        const tools=(f.catalog??['codex','claude']).map(id=>({id,version:'1.2.3',profileKnown:id!=='unrecognized',
          nativeLoginSupported:id==='codex',backgroundSupported:id!=='aider',
          displayName:({codex:'Codex',claude:'Claude Code',opencode:'OpenCode'})[id]??id,
          sourceIds:items.filter(s=>s.descriptor.agent===id).map(s=>s.descriptor.id)}))
        const toolId=m.query.parameters?.toolId
        const selected=items.find(s=>s.descriptor.id===m.query.selectionId)??
          (!m.query.selectionId?(items.find(s=>s.descriptor.agent===(toolId??tools[0]?.id))??null):null)
        const selectedTool=tools.find(t=>t.id===(toolId??selected?.descriptor.agent))??null
        const total=tools.length+items.filter(s=>!tools.some(t=>t.sourceIds.includes(s.descriptor.id))).length
        const localManagement={encryptionReady:true,nativeLoginReady:false,disabled:selected===claude,
          methods:[{action:'configure_key',enabled:true},...(selected===f.local?[{action:'start_login',enabled:false}]:[])],
          allowedActions:['configure_key','create_account','rename_account','sign_out','set_default']}
        if(selected===claude){
          const row={id:'640d011f-829f-48e9-9263-d380703e3095',label:'Claude QA',state:'signed_out',method:'api_key',inUse:false,isDefault:true}
          respond('data',{items,meta:{page:1,pageSize:20,total,tools,selectedTool,selected,missingSelection:false,
            localManagement,accounts:[row],defaultAccountId:row.id,defaultRevision:1,
            missingAccountSelection:false,account:{...row,revision:1,agent:'claude',identity:null,encryptionReady:true,
              nativeLoginReady:false,executionReady:false,executionReason:'fixture'}}})
          return
        }
        const current=f.accounts.find(a=>a.id===(m.query.parameters?.accountId??f.defaultAccountId))
        f.local.status.state=f.accounts.find(a=>a.id===f.defaultAccountId).state
        respond('data',{items,meta:{page:1,pageSize:20,total,tools,selectedTool,selected,missingSelection:!!m.query.selectionId&&!selected,
          localManagement:selected===f.local?localManagement:null,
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
  await frame.getByRole('button',{name:'退出登录'}).waitFor()
  assert.equal(await frame.getByRole('button',{name:'账号登录'}).count(),0)
  assert.equal(await frame.getByText('账号已保存',{exact:true}).count(),1)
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
  await frame.getByText('此来源仅支持 API Key。').waitFor()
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
  await frame.getByRole('button',{name:/Codex LoopFactory/}).click()
  await frame.locator('[aria-current=page]').filter({hasText:'Codex'}).waitFor()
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
  await t.test('narrow strip keeps the fourth Agent fully visible after switching and resizing',async()=>{
    await page.evaluate(()=>{
      const f=window.fixture
      f.extra=[{...f.external,descriptor:{...f.external.descriptor,id:'fourth',agent:'fourth'}}]
      f.scopeRevision++
      f.init({selectionId:'local.codex'})
    })
    await frame.getByRole('button',{name:/fourth/}).click()
    await frame.getByRole('heading',{name:'fourth',exact:true}).waitFor()
    const assertVisible = async () => {
      const bounds = await frame.locator('.account-source[aria-current="page"]').evaluate(async card=>{
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
        const strip = card.parentElement.getBoundingClientRect()
        const rect = card.getBoundingClientRect()
        return {left:rect.left-strip.left,right:strip.right-rect.right}
      })
      assert.ok(bounds.left >= -1 && bounds.right >= -1, 'Active card is clipped: '+JSON.stringify(bounds))
    }
    await assertVisible()
    await page.setViewportSize({width:1100,height:740})
    await assertVisible()
    await page.setViewportSize({width:360,height:740})
    await assertVisible()
  })
  // Each Agent has a single entry even when several integrations contribute account sources.
  const before = await page.evaluate(()=>{
    const f=window.fixture
    f.extra=['codex','codex'].map((agent,i)=>({...f.external,descriptor:{...f.external.descriptor,
      id:'extra.'+i,agent,label:{en_US:'SSO '+i,zh_Hans:'企业登录 '+i}}}))
    f.scopeRevision++
    f.init({selectionId:'local.codex'})
    return f.actions.length
  })
  await frame.getByRole('button',{name:/Codex 3 个账号来源/}).waitFor()
  assert.equal(await frame.getByRole('button',{name:/Codex 3 个账号来源/}).count(),1)
  await frame.getByRole('button',{name:'企业登录 1'}).click()
  await frame.getByRole('button',{name:'打开账号管理'}).waitFor()
  assert.equal(await page.evaluate(()=>window.fixture.selection),'extra.1')
  await page.evaluate(()=>{
    const f=window.fixture
    f.extra.push(...['codex','test-cli','another-cli'].map((agent,i)=>({...f.external,descriptor:{...f.external.descriptor,
      id:'more.'+i,agent,label:{en_US:'Company '+i,zh_Hans:'公司账号 '+i}}})))
    f.scopeRevision++
    f.init({selectionId:'local.codex'})
  })
  await frame.getByRole('button',{name:'LoopFactory 账号',exact:true}).click()
  await t.test('keyboard highlight follows focus for sources',()=>checkKeyboardHighlight(frame,frame.getByPlaceholder('搜索账号来源')))
  await frame.getByPlaceholder('搜索账号来源').fill('公司账号')
  await frame.getByRole('option',{name:'公司账号 0'}).click()
  await frame.getByRole('button',{name:'打开账号管理'}).waitFor()
  assert.equal(await page.evaluate(()=>window.fixture.selection),'more.0')
  await frame.getByRole('button',{name:'Codex',exact:true}).click()
  await t.test('keyboard highlight follows focus for agents',()=>checkKeyboardHighlight(frame,frame.getByRole('combobox')))
  await frame.getByRole('combobox').fill('test-cli')
  await frame.getByRole('option',{name:'test-cli'}).click()
  await frame.getByRole('heading',{name:'test-cli'}).waitFor()
  assert.equal(await page.evaluate(()=>window.fixture.selection),'more.1')
  await t.test('catalog-only tools remain inspectable without exposing account controls',async()=>{
    await page.evaluate(()=>{
      const f=window.fixture
      f.extra=[]
      f.catalog=['codex','opencode','aider','claude','qwen','kimi','codebuddy','unrecognized']
      f.scopeRevision++
      f.init({selectionId:'local.codex'})
    })
    await frame.getByRole('button',{name:'Codex',exact:true}).click()
    await frame.getByRole('option',{name:'OpenCode',exact:true}).click()
    await frame.getByRole('status').filter({hasText:'没有可管理的 OpenCode'}).waitFor()
    assert.equal(await frame.getByRole('button',{name:'配置 API Key'}).count(),0)
    assert.equal(await frame.getByRole('button',{name:'新增账号'}).count(),0)
    await page.waitForFunction(()=>window.fixture.commands.at(-1)?.parameters?.toolId==='opencode')
    assert.equal(await page.evaluate(()=>window.fixture.commands.at(-1).selectionId),undefined)
    await page.setViewportSize({width:1100,height:740})
    await frame.locator('main[aria-busy="false"]').waitFor()
    if(process.env.LOOPFACTORY_UI_SCREENSHOT)await page.screenshot({path:process.env.LOOPFACTORY_UI_SCREENSHOT,animations:'disabled'})
    await frame.getByRole('button',{name:/unrecognized/}).click()
    await frame.getByRole('status').filter({hasText:'宿主未识别'}).waitFor()
    await frame.getByRole('button',{name:/Codex LoopFactory/}).click()
    await frame.getByRole('button',{name:'配置 API Key'}).waitFor()
  })
  await t.test('refresh clears the draft when the implicit default account changes',async()=>{
    await page.evaluate(()=>{
      const f=window.fixture
      f.defaultAccountId=f.accounts[0].id
      f.scopeRevision++
      f.init()
    })
    await frame.getByRole('heading',{name:'Personal',exact:true}).waitFor()
    await frame.getByRole('button',{name:'修改名称',exact:true}).click()
    await frame.getByLabel('账号名称',{exact:true}).fill('Draft for first account')
    await page.evaluate(()=>{window.fixture.defaultAccountId=window.fixture.accounts[1].id})
    await frame.getByRole('button',{name:'刷新',exact:true}).click()
    await frame.getByRole('heading',{name:'备用 Codex',exact:true}).waitFor()
    assert.equal(await frame.getByLabel('账号名称',{exact:true}).count(),0)
  })
  await t.test('a reordered catalog clears the editor before displaying another tool',async()=>{
    await page.evaluate(()=>{
      const f=window.fixture
      f.scopeRevision++
      f.init()
    })
    await frame.getByRole('heading',{name:'备用 Codex',exact:true}).waitFor()
    await frame.getByRole('button',{name:'配置 API Key',exact:true}).click()
    await frame.getByLabel('API Key',{exact:true}).fill('unsaved-test-value')
    await page.evaluate(()=>{window.fixture.catalog=['claude','codex']})
    await frame.getByRole('button',{name:'刷新',exact:true}).click()
    await frame.getByRole('heading',{name:'Claude QA',exact:true}).waitFor()
    assert.equal(await frame.locator('input[type=password]').count(),0)
    await frame.getByRole('button',{name:'配置 API Key',exact:true}).click()
    assert.equal(await frame.getByLabel('API Key',{exact:true}).inputValue(),'')
  })
  await t.test('login polling discards drafts when the default account changes without navigation',async()=>{
    await page.evaluate(()=>{
      const f=window.fixture
      f.scopeRevision++
      f.defaultAccountId=f.accounts[0].id
      f.accounts[1].state='signing_in'
      f.catalog=['codex','claude']
      f.init()
    })
    await frame.getByRole('heading',{name:'Personal',exact:true}).waitFor()
    await frame.getByRole('button',{name:'修改名称',exact:true}).click()
    await frame.getByLabel('账号名称',{exact:true}).fill('Draft while polling')
    await page.evaluate(()=>{
      const f=window.fixture
      f.accounts[1].state='ready'
      f.defaultAccountId=f.accounts[1].id
    })
    await frame.getByRole('heading',{name:'备用 Codex',exact:true}).waitFor()
    assert.equal(await frame.getByLabel('账号名称',{exact:true}).count(),0)
  })
  await t.test('navigation uses the corrected page when the restored page no longer exists',async()=>{
    await page.evaluate(()=>{
      const f=window.fixture
      f.scopeRevision++
      f.catalog=['codex','claude']
      f.init({parameters:{page:2}})
    })
    await frame.getByRole('heading',{name:'备用 Codex',exact:true}).waitFor()
    await frame.getByRole('button',{name:/Claude Code API Key/}).click()
    await page.waitForFunction(()=>window.fixture.commands.at(-1)?.parameters?.toolId==='claude')
    assert.equal(await page.evaluate(()=>window.fixture.commands.at(-1).parameters.page),1)
  })
  assert.equal(await page.evaluate(()=>window.fixture.actions.length),before)
  assert.ok(await frame.locator('main').evaluate(el=>el.scrollWidth<=el.clientWidth))
  assert.deepEqual(errors,[])
})
