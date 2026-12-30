const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs'), vm = require('node:vm');
const {createEventIngress} = require('../public/js/event-ingress.mjs');
const source = fs.readFileSync(require('node:path').join(__dirname,'../public/js/app.js'),'utf8');
const between = (a,b) => source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
const flush = () => new Promise(setImmediate);
function harness() {
  const S = { _accountGen:0, _renderGen:1, route:'events', sysTab:'overview', identityTab:'people', cameras:[], events:[],recent:[],eventExtra:{}, replaySegs:[], replayAllEvents:[], pack:{}, grants:{}, alerts:[], evCam:'',evType:'',q:'' };
  const listeners = {}, overlays = [], calls = [], notices = [], timers = new Map(); let next = 0;
  const frame = {innerHTML:''};
  const root = {addEventListener:(name, fn)=>listeners[name]=fn, insertAdjacentHTML:(_,html)=>{const el={html,remove:()=>overlays.splice(overlays.indexOf(el),1)}; overlays.push(el);}};
  class Form { constructor(form) { this.map = new Map(Object.entries(form.values)); } entries(){return this.map.entries();} delete(k){this.map.delete(k);} get(k){return this.map.get(k);} }
  const ctx = vm.createContext({ S, root, frame:()=>frame, FormData:Form, AbortController, URL:{revokeObjectURL:()=>{}}, blobs:new Set(), zoomMap:new Map(),
    Date, Set, Map, Number, Math, String, Object, encodeURIComponent,
    $:()=>null, $$:(sel)=>sel==='.modal-bg'?overlays.slice():[],
    modalHtml:(kind)=>kind, resetReplayMedia:()=>{}, cancelSnapshots:()=>{}, stopLiveEvents:()=>{}, closeEventPop:()=>{}, closeEventVideo:()=>{},
    stopAllPlayers:()=>{}, discardMosaic:()=>{}, go:()=>{}, toast:(...v)=>notices.push(v), confirm:()=>true,
    api:{ request:async(path,opts)=>{calls.push(['request',path,opts.body]);return {};}, get:async()=>[], post:async(...v)=>{calls.push(['post',...v]);return {job_id:1};}, put:async(...v)=>calls.push(['put',...v]), logout:()=>{} },
    asList:(x)=>Array.isArray(x)?x:Object.values(x||{}).find(Array.isArray)||[], eventList:(x)=>Array.isArray(x)?x:x.events||[],
    camId:c=>String(c.id), loadTripwires:async()=>{}, extraLooksEmpty:()=>false, hydrateEventExtras:async()=>{}, loadEventTrack:async()=>{},
    eventsPage:()=> 'EVENTS', systemPage:()=> 'SYSTEM', idsPage:()=> 'IDS',trainingPage:()=> 'TRAINING',integPage:()=> 'INTEG',
    bindEventOverlay:()=>{}, hydrate:async()=>{}, viewZoom:()=>{}, loadCameras:async()=>{}, render:async()=>{}, formData:(form)=>form.values,
    segAt:(at)=>S.replaySegs.find(s=>at>=s.start&&at<s.end)?{seg:S.replaySegs.find(s=>at>=s.start&&at<s.end)}:null,
    setInterval:(fn)=>{timers.set(++next,fn);return next;}, clearInterval:id=>timers.delete(id),setTimeout:(fn)=>{timers.set(++next,fn);return next;},clearTimeout:id=>timers.delete(id),
  });
  vm.runInContext(between('function clearAccountState()', 'async function render()'),ctx);
  vm.runInContext(between('async function renderEvents()', '\nroot.addEventListener("submit"'),ctx);
  vm.runInContext(between('root.addEventListener("submit"', '\nroot.addEventListener("pointerdown"'),ctx);
  const event=(act,values={},dataset={})=>{const el={dataset:{act,...dataset},values,tagName:'BUTTON',classList:{contains:()=>false},closest:()=>el};return {target:el,preventDefault(){},stopPropagation(){},el};};
  return {S,ctx,frame,overlays,calls,notices,timers,event,submit:async(act,v,d)=>listeners.submit(event(act,v,d)),click:async(act,d)=>listeners.click(event(act,{},d))};
}
test('late enrichment from a previous account does not repopulate event state', async () => {
 const state = {_accountGen: 1, _liveSeen: new Set(), recent: []};
 const painted = []; let finish;
 const accept = createEventIngress({state, normalize: (event) => event, known: () => false, enrich: () => new Promise((resolve) => { finish = resolve; }), paint: (event) => painted.push(event)});
 const pending = accept({id:'private-a'});state._accountGen++;state._liveSeen=new Set();state.recent=[];finish({id:'private-a'});await pending;
 assert.deepEqual(state.recent,[]);assert.deepEqual(painted,[]);assert.deepEqual([...state._liveSeen],[]);
});

test('current-account live events are added once and painted', async () => {
 const state={_accountGen:4,_liveSeen:new Set(),recent:[]};const painted=[];const event={id:'current'};
 const accept=createEventIngress({state,normalize:(value)=>value,known:(id)=>state.recent.some((item)=>item.id===id),enrich:async(value)=>value,paint:(value)=>painted.push(value)});
 await accept(event);await accept(event);assert.deepEqual(state.recent,[event]);assert.deepEqual(painted,[event]);
});

test('live-event deduplication retains a bounded recent-ID window', async () => {
 const state={_accountGen:4,_liveSeen:new Set(),recent:[]};const painted=[];
 const accept=createEventIngress({state,normalize:(value)=>value,known:(id)=>state._liveSeen.has(String(id))||state.recent.some((item)=>item.id===id),enrich:async(value)=>value,paint:(value)=>painted.push(value)});
 for(let id=0;id<1002;id++) await accept({id:`event-${id}`});
 assert.equal(state._liveSeen.size,1000);
 assert.equal(state._liveSeen.has('event-0'),false);
 assert.equal(state._liveSeen.has('event-1'),false);
 assert.equal(state._liveSeen.has('event-2'),true);
 await accept({id:'event-1001'});
 assert.equal(painted.length,1002,'a retained ID is still suppressed as a duplicate');
});

test('account cleanup clears owned caches and selections, and login initialization uses it',async()=>{
 const h=harness(); Object.assign(h.S,{event:{id:'a'},eventPop:{id:'a'},eventTrack:{},replayCam:'private',replayAllEvents:[1],grants:{a:1},modal:{kind:'enroll'},recent:[1],_grantWait:{a:Promise.resolve()}});
 h.ctx.syncModal();h.ctx.clearAccountState();
 for(const key of ['event','eventPop','eventTrack','modal','selected']) assert.equal(h.S[key],null);
 for(const key of ['events','recent','replayAllEvents','replaySegs'])assert.equal(h.S[key].length,0);
 assert.equal(h.S.replayCam,'');assert.equal(Object.keys(h.S.grants).length,0);assert.equal(h.overlays.length,0);
 assert.match(between('function enterDemo()', 'function formData('),/clearAccountState()/);
});
test('modal replacement and real close handler do not accumulate overlays',async()=>{
 const h=harness(); h.ctx.syncModal({kind:'one'});h.ctx.syncModal({kind:'two'});assert.equal(h.overlays.length,1);
 await h.click('close-modal');assert.equal(h.overlays.length,0);assert.equal(h.S.modal,null);
});
test('camera buttons keep live playback live and preserve the archive timestamp outside live mode',async()=>{
 const h=harness(); const renders=[]; const rail=[];
 h.ctx.render=async()=>renders.push([h.S.replayCam,h.S.replayLive,h.S.replayPlaying,h.S.replayAt]);
  h.ctx.refreshReplayRail=()=>rail.push(h.S.replayEvAll);
 h.ctx.loadReplayRail=async()=>{};
 const now=Date.now(); Object.assign(h.S,{replayCam:'a',replayAt:now-1000,tlStart:now-86400000,tlEnd:now+1000,replayLive:true,replayPlaying:false,replayEvAll:true,replayEventId:'e'});
 await h.click('rp-cam',{id:'b'});
 assert.deepEqual(renders[0].slice(0,3),['b',true,true]);
 assert.equal(h.S.replayEvAll,true);
 assert.ok(renders[0][3]>=now); assert.equal(h.S.replayEventId,null);
 await h.click('rp-ev-cam',{id:''}); await h.click('rp-ev-cam',{id:'b'});
 assert.deepEqual(rail,[true,false]); assert.equal(renders.length,1);
 await h.click('rp-ev-cam',{id:'a'}); assert.deepEqual(renders[1].slice(0,3),['a',true,true]);
 Object.assign(h.S,{replayLive:false,replayAt:123000,replayPlaying:false});
 await h.click('rp-cam',{id:'b'}); assert.deepEqual(renders[2],['b',false,false,123000]);
});
test('camera edit preserves source type and disabled state while creation supplies defaults',async()=>{
 const h=harness();await h.submit('save-cam',{name:'new',rtsp_main:'rtsp://same',rtsp_sub:''},{id:'off-onvif'});
 const [,path,payload]=h.calls[0];assert.equal(path,'/api/cameras/off-onvif');assert.equal('source_type' in payload,false);assert.equal('enabled' in payload,false);
 await h.submit('save-cam',{name:'created'},{id:''}); assert.equal(h.calls[1][2].source_type,'rtsp');assert.equal(h.calls[1][2].enabled,true);
});
test('successful empty results remain empty, failure fallback honors all filters and selection ownership',async()=>{
 const h=harness();h.S.event={id:'old'};h.S.evType='vehicle';h.S.q='absent';h.S.recent=[{id:'a',type:'person'},{id:'b',type:'vehicle',summary:'absent'}];
 await h.ctx.renderEvents();assert.equal(h.S.events.length,0);assert.equal(h.S.event,null);
 h.ctx.api.get=async()=>{throw Error('offline')};await h.ctx.renderEvents();assert.equal(h.S.events.length,1);assert.equal(h.S.event.id,'b');
 h.S.q='no-match';await h.ctx.renderEvents();assert.equal(h.S.event,null);
});
test('stale async page loaders never overwrite a newer route',async()=>{
 for(const name of ['renderEvents','renderIds','renderTraining','renderInteg','renderSystem']){
  const h=harness();let resolve;let first=true;h.ctx.api.get=()=>first?(first=false,new Promise(r=>resolve=r)):Promise.resolve([]);
  const pending=h.ctx[name]();h.S._renderGen++;h.S.route='addons';h.frame.innerHTML='ADDONS';resolve([]);await pending;assert.equal(h.frame.innerHTML,'ADDONS',name);
 }
});
test('overview and users load only tab-specific requests and reuse shell metrics',async()=>{
 const h=harness();const urls=[];h.ctx.api.get=async(url)=>{urls.push(url);return {};};await h.ctx.renderSystem();assert.deepEqual(urls,['/api/system/services','/api/system/version','/api/recordings/health','/api/detection/status']);
 urls.length=0;h.S.sysTab='users';await h.ctx.renderSystem();assert.deepEqual(urls,['/api/users']);
 urls.length=0;h.S.sysTab='storage';h.ctx.api.get=async(url)=>{urls.push(url);if(url.endsWith('/storage'))throw Object.assign(Error('forbidden'),{status:403});return {cameras:[{status:'healthy'}]};};
 await h.ctx.renderSystem();assert.deepEqual(urls,['/api/system/storage','/api/recordings/health']);assert.equal(h.S.pack.errors.storage,403);assert.equal(h.S.pack.recordings.cameras[0].status,'healthy');
});
test('replay sidebar pages independently of the time axis and discard previous account results',async()=>{
 const h=harness();const requests=[];let late;h.ctx.REPLAY_RAIL_LIMIT=2;h.ctx.toMs=Number;h.ctx.refreshReplayRail=()=>{};
 vm.runInContext(between('function replayRailKey()', 'function replayRailHtml()'),h.ctx);
 Object.assign(h.S,{route:'replay',replayCam:'a',replayEvAll:false,tlStart:10000,tlEnd:20000});
 h.ctx.api.get=async(url,query)=>{requests.push([url,query.camera,query.offset]);return query.offset?{total:3,events:[{id:1,event_time:10,camera_id:'a'}]}:{total:3,events:[{id:3,event_time:30,camera_id:'a'},{id:2,event_time:20,camera_id:'a'}]};};
 await h.ctx.loadReplayRail(); await h.ctx.loadReplayRail({more:true});
 assert.deepEqual(Array.from(h.ctx.replayRailEvents(),e=>e.id),[3,2,1]);
 assert.deepEqual(requests,[['/api/events','a',0],['/api/events','a',2]]);
 h.S.tlStart=99999;h.S.replayLive=true;await h.ctx.loadReplayRail();assert.equal(h.ctx.replayRailEvents().length,3);
 h.S.replayEvAll=true;h.ctx.api.get=()=>new Promise(r=>late=r);const pending=h.ctx.loadReplayRail();h.ctx.clearAccountState();late({events:[{id:'private',event_time:30}]});await pending;
 assert.deepEqual(Object.keys(h.S._replayRailPages),[]);
});
test('people and pet submit real multipart with image and species contract',async()=>{
 const h=harness();const photo={name:'photo.jpg'};await h.submit('do-enroll',{name:'A',image:photo,species:'cat'});
 assert.equal(h.calls[0][1],'/api/people');assert.ok(h.calls[0][2] instanceof h.ctx.FormData);assert.equal(h.calls[0][2].get('image'),photo);assert.equal(h.calls[0][2].get('species'),undefined);
 h.S.identityTab='pets';await h.submit('do-enroll',{name:'Cat',image:photo,species:'cat'});assert.equal(h.calls[1][1],'/api/pets');assert.equal(h.calls[1][2].get('species'),'cat');
});
test('restart convert GB HomeKit and export execute documented real APIs before success',async()=>{
 const h=harness();for(const [act,data] of [['restart',{name:'api'}],['convert',{name:'model x'}],['gb-refresh',{}],['hk-toggle',{id:'cam/a'}]])await h.click(act,data);
 assert.deepEqual(h.calls.map(c=>c[1]),['/api/system/services/api/restart','/api/tensorrt/convert/model%20x','/api/gb28181/refresh','/api/homekit/cameras/cam%2Fa/toggle']);
 Object.assign(h.S,{replayAt:120,replayCam:'a',tlStart:0,tlEnd:500,replaySegs:[{start:100,end:200}]});await h.click('export-rec');assert.equal(h.calls[4][1],'/api/recordings/export');assert.deepEqual(JSON.parse(JSON.stringify(h.calls[4][2])),{camera_id:'a',start_ms:100,end_ms:200});
 h.ctx.api.post=async()=>{throw Error('backend error');};h.notices.length=0;await h.click('restart',{name:'api'});assert.deepEqual(h.notices,[['backend error','bad']]);
});
test('actual account loader responses are inert after new session',async()=>{
 const h=harness();vm.runInContext(between('async function loadMe()', 'const FINDING_WHY'),h.ctx);
 let resolve;h.ctx.api.get=()=>new Promise(r=>resolve=r);const pending=h.ctx.loadMe();h.ctx.clearAccountState();resolve({username:'old'});await pending;assert.equal(h.S.me,null);
 const cameras=h.ctx.loadCameras();h.ctx.clearAccountState();resolve([{id:'private'}]);await cameras;assert.equal(h.S.cameras.length,0);
});
test('unknown metrics and services never use fabricated real-page values',()=>{
 const body=between('function systemPage(', 'function addonsPage(');assert.ok(!body.includes('?? 18'));assert.ok(!body.includes('?? 1240'));assert.ok(!body.includes('[{ name: "api" }'));
});

test('snapshot polling locks each camera, aborts on deadline/leave, and releases blob registrations',async()=>{
 const h=harness(), pending=[], revoked=[];let seq=0;
 const img={isConnected:true,src:''},tile={dataset:{id:'cam'}};
 h.ctx.document={hidden:false,body:{classList:{contains:cls=>cls==='yk-home'}}};
 h.ctx.$=(sel)=>sel==='img'?img:null;h.ctx.$$=(sel)=>sel==='.mtile'?[tile]:[];
 h.ctx.isTilePlaying=()=>false;h.ctx.blobUrl=()=>{const url='blob:'+ ++seq;h.ctx.blobs.add(url);return url;};
 h.ctx.URL.revokeObjectURL=url=>revoked.push(url);
 h.ctx.api.blob=(path,query,opts)=>new Promise((resolve,reject)=>{pending.push({resolve,reject,opts});opts.signal.addEventListener('abort',()=>reject(Error('aborted')));});
 vm.runInContext(between('const snapshotRequests =', 'function tileVideo('),h.ctx);
 h.ctx.startSnapRefresh();const tick=[...h.timers.values()][0];for(let i=0;i<10;i++)tick();assert.equal(pending.length,1);
 pending[0].resolve({blob:{}});await flush();tick();assert.equal(pending.length,2);pending[1].resolve({blob:{}});await flush();
 assert.equal(img.src,'blob:2');assert.equal(h.ctx.blobs.size,1);assert.deepEqual(revoked,['blob:1']);
 tick();const deadline=[...h.timers.values()].at(-1);deadline();await flush();assert.equal(pending[2].opts.signal.aborted,true);
 tick();assert.equal(pending.length,4);h.ctx.cancelSnapshots();assert.equal(pending[3].opts.signal.aborted,true);await flush();
});

test('enrollment handler connects actual API request to fetch with multipart body, not JSON',async()=>{
 const h=harness();const fetched=[];
 const apiSource=fs.readFileSync(require('node:path').join(__dirname,'../public/js/api.js'),'utf8').replaceAll('export ','');
 const storage={getItem:()=>'',setItem:()=>{},removeItem:()=>{}};
 const ac=vm.createContext({localStorage:storage,URLSearchParams,AbortController,DOMException,Response,ReadableStream,Blob,setTimeout,clearTimeout,
  fetch:async(path,init)=>{fetched.push({path,init});return new Response(JSON.stringify({code:0,data:{id:1}}),{headers:{'Content-Type':'application/json'}});}});
 vm.runInContext(apiSource+'\nglobalThis.actualApi=api;',ac);h.ctx.api.request=ac.actualApi.request.bind(ac.actualApi);
 for(const tab of ['people','pets']){h.S.identityTab=tab;await h.submit('do-enroll',{name:'name',image:{name:'photo.jpg'},species:'cat'});}
 assert.equal(fetched.length,2);for(const row of fetched){assert.equal(row.init.method,'POST');assert.ok(row.init.body instanceof h.ctx.FormData);assert.equal(row.init.headers['Content-Type'],undefined);assert.equal(typeof row.init.body,'object');}
 assert.equal(fetched[0].path,'/api/people');assert.equal(fetched[1].path,'/api/pets');
});

test('stale delayed gate never discards newly logged-in mosaic',async()=>{
 const h=harness();let resolve, discarded=0;h.ctx.discardMosaic=()=>discarded++;h.ctx.gateView=()=> 'GATE';
 vm.runInContext(between('async function renderGate()', 'async function renderHome('),h.ctx);
 let first=true;h.ctx.api.get=async()=>first?(first=false,new Promise(r=>resolve=r)):{};
 const pending=h.ctx.renderGate();h.S._renderGen++;h.S.route='home';h.frame.innerHTML='NEW HOME';resolve({});await pending;
 assert.equal(discarded,0);assert.equal(h.frame.innerHTML,'NEW HOME');
});
test('stale render hydration completion skips clock media blob and SSE side effects',async()=>{
 const h=harness();let finishHydration;const effects=[];
 Object.assign(h.ctx,{parseHash:()=>({parts:['addons'],query:{}}),mosaicAlive:()=>false,parkMosaicAudio:()=>{},stopPagePlayers:()=>{},
 document:{body:{classList:{remove:()=>{}}}},replayTimer:0,
 loadMe:async()=>{},loadCameras:async()=>{},loadUnread:async()=>{},loadShellPack:async()=>{},loadRecentEvents:async()=>{},
 addonsPage:()=> 'ADDONS',hydrate:()=>new Promise(r=>finishHydration=r),
 bindClock:()=>effects.push('clock'),applyMediaVolume:()=>effects.push('volume'),wipeBlobs:()=>effects.push('blobs'),ensureLiveEvents:()=>effects.push('sse')});
 h.ctx.api.token='token';vm.runInContext(between('async function render() {','async function renderGate('),h.ctx);
 const pending=h.ctx.render();await flush();assert.equal(typeof finishHydration,'function');h.S._renderGen++;h.S.route='home';finishHydration();await pending;
 assert.deepEqual(effects,[]);
});
