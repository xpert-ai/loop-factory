// Explicit development-only View Host. No API, credentials or real records.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { renderRemoteReactIframeHtml } from '@xpert-ai/plugin-sdk'
const output = new URL('../dist/remote-components/dashboard/', import.meta.url)
async function entry() {
  const [appScript, appCss] = await Promise.all(['app.js', 'app.css'].map(file => readFile(new URL(file, output), 'utf8')))
  return renderRemoteReactIframeHtml({ title: 'LoopFactory development fixture', appScript, appCss, reactUmd: '', reactDomUmd: '' })
}
const html = `<!doctype html><html><head><meta charset="utf-8"><title>LoopFactory fixture</title></head>
<body style="margin:0;height:100vh;display:flex;flex-direction:column"><div style="padding:6px;font:12px system-ui;background:#fff7ed;color:#7c2d12">Development fixture — synthetic data, no live API or execution</div><iframe title="LoopFactory fixture" src="/entry" style="border:0;flex:1;width:100%;min-height:0" sandbox="allow-scripts"></iframe>
<script>
const id = n => '00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const work = {total:12,completed:7,running:2,blocked:1,failed:1,cancelled:0,unknown:1};
const attempts = {total:8,queued:0,running:1,waiting:1,succeeded:4,failed:1,cancelled:0,unknown:1,terminal:5,successRate:0.8,retries:1};
const current = {work,business:work,needsYou:1};
const executions = {attempts,timing:{samples:5,unavailable:3,totalMs:120000,meanMs:24000,medianMs:20000,p95Ms:45000}};
const projects=[{projectId:id(1),name:'Fixture review project',archived:false},{projectId:id(2),name:'Fixture empty project',archived:false}];
const f=window.fixture={revision:1,locale:'zh_Hans',theme:{mode:'light',density:'default'},parameters:{projectId:id(1),days:30},commands:[],requests:[],fail:false,failNavigation:false,delay:0};
const frame=()=>document.querySelector('iframe').contentWindow;
const send=value=>frame().postMessage({channel:'xpertai.remote_component',protocolVersion:1,instanceId:'fixture',scopeRevision:f.revision,...value},'*');
f.init=()=>send({type:'init',locale:f.locale,theme:f.theme,runtimeScope:{projectId:f.parameters.projectId,conversationId:null},manifest:{key:'fixture__operations_dashboard'},initialQuery:{parameters:f.parameters}});
f.scope=projectId=>{f.revision++;f.parameters={projectId,days:30};f.init()};
function model(p){
 const empty=p.projectId===id(2),zero=v=>Object.fromEntries(Object.keys(v).map(k=>[k,k==='successRate'?null:0]));
 const c=empty?{work:zero(work),business:zero(work),needsYou:0}:current;
 const e=empty?{...executions,attempts:zero(attempts)}:executions;
 const rows=empty?[]:[{id:id(11),title:'Review inventory change',templateKey:'code-review.local-git',templateVersion:'1.0.0',runState:'awaiting_new_subject',authority:'platform',current:c,executions:e},{id:id(12),title:'Verify delivery files',templateKey:'fixture.delivery',templateVersion:'1.0.0',runState:'active',authority:'platform',current:c,executions:e}];
 const filtered=rows.filter(r=>!p.filter||p.filter==='all'||p.filter==='needsYou'&&r.current.needsYou>0||r.current.work[p.filter]>0);
 return {items:[],meta:{projects,selectedProjectId:p.projectId,days:p.days??30,
 analytics:{status:'ready',value:{projectId:p.projectId,snapshotAt:'2026-12-07T08:00:00.000Z',businessScope:'current_rounds',executionScope:'recorded_history_started_in_window',window:{from:'2026-11-07T08:00:00.000Z',to:'2026-12-07T08:00:00.000Z'},current:c,executions:e,coverage:{instances:rows.length,instancesWithoutCurrentRound:0,recordedAttempts:empty?0:8,attemptsWithoutStartTime:0,attemptsOutsideWindow:0,sharedAcrossInstances:0}}},
 catalog:{status:'ready',value:{sops:[{key:'loopfactory.review-local@1',status:'scenario-adapter',availability:'in-project-catalog',templates:[{templateRef:'code-review.local-git@1.0.0'}]},{key:'loopfactory.feature-pr@1',status:'pending-acceptance',availability:'not-in-project-catalog',templates:[]}]}},
 runs:{items:filtered,total:filtered.length,page:1,pageSize:20}}};
}
addEventListener('message',event=>{
 if(event.source!==frame()||event.data?.channel!=='xpertai.remote_component')return;
 const m=event.data;
 if(m.type==='ready')f.init();
 if(m.type==='requestData'){
  f.requests.push(m.query);const value=model(m.query.parameters),revision=m.scopeRevision,fail=f.fail;
  setTimeout(()=>send({type:fail?'error':'data',requestId:m.requestId,scopeRevision:revision,...(fail?{code:'forbidden'}:{data:value})}),f.delay);
 }
 if(m.type==='invokeClientCommand'){
  f.commands.push(m.payload);
  send({type:'clientCommandResult',requestId:m.requestId,result:{success:!f.failNavigation,...(f.failNavigation?{code:'unsupported_target'}:{})}});
  if(!f.failNavigation&&m.payload.target==='workbench.view'){f.parameters=m.payload.parameters;f.init()}
 }
});
</script></body></html>`
const server = createServer(async (request, response) => {
  if (request.url === '/favicon.ico') { response.writeHead(204).end(); return }
  if (!['/', '/entry'].includes(request.url)) { response.writeHead(404).end(); return }
  try {
    const content = request.url === '/entry' ? await entry() : html
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
    response.end(content)
  } catch { response.writeHead(500).end('Build the plugin before opening the fixture.') }
})
server.listen(4107, '127.0.0.1', () => console.log('Synthetic fixture: http://127.0.0.1:4107'))
