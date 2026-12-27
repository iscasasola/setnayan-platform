/**
 * 📷 THE iPHONE CAMERA CHECK (27 Dec 2026) — FOR ONE CHECK, THEN REMOVED.
 * Question: does an iPhone give the camera to a page opened from the phone's own copy, in flight mode, in Safari and in the
 * app on the Home Screen? No computer can answer it. Two bare pages, for our admins only:
 *   · the start page (`/admin/camera-check`) puts the second one on the phone;
 *   · the second (`/admin/camera-check/kept`) exists nowhere on our server: a small worker of its own, which holds only the
 *     addresses under this one, answers it. `public/sw.js` is not touched.
 * No event, no name, no picture kept or sent. "Finish" takes the worker away again, and it ends by itself after END.
 * To remove: this file, its test, `app/admin/camera-check/`, the `match` in `admin-pages.ts`, the link in the offline surface,
 * and its line in two tests (`every-camera-comes-back`, `offline/the-queue-is-sent-with-the-app-closed`), which ask for it.
 */
export const CAMERA_CHECK = '/admin/camera-check';
/** The check is over after this day, also when nobody removed it. */
export const CAMERA_CHECK_END = Date.UTC(2027, 0, 31);
export const cameraCheckOpen = (now = Date.now()) => now < CAMERA_CHECK_END;

const page = (title: string, body: string, script: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex"><title>${title}</title><style>
body{margin:0;padding:max(24px,env(safe-area-inset-top)) 20px 40px;font:20px/1.45 system-ui,sans-serif;color:#1e2229;background:#fbfaf7}
main{max-width:30rem;margin:auto}h1{font-size:26px;margin:0 0 16px}#say{font-size:24px;font-weight:700;margin:20px 0}#say.big{font-size:44px;line-height:1.1}
button,a.b{display:block;box-sizing:border-box;width:100%;min-height:60px;margin:14px 0;padding:14px;border:0;border-radius:14px;background:#1e2229;color:#fff;font:700 20px/1.4 system-ui,sans-serif;text-align:center;text-decoration:none}
button.q{background:none;color:#1e2229;border:2px solid #1e2229}[hidden]{display:none!important}video{width:100%;border-radius:14px;background:#000}</style></head><body><main>${body}</main><script>${script}</script></body></html>`;

/** Where it runs, in the words the owner uses. */
const WHERE = `var where=(navigator.standalone===true||matchMedia('(display-mode: standalone)').matches)?'the Setnayan app':'Safari';`;

const START_SCRIPT = `${WHERE}
var say=document.getElementById('say'),go=document.getElementById('go');
function no(e){say.textContent='Not ready: '+(e&&e.message||e)+'. Close this page and open it again.'}
if(!('serviceWorker' in navigator))no('this phone does not allow it here');
else navigator.serviceWorker.register('${CAMERA_CHECK}/worker',{scope:'${CAMERA_CHECK}/'}).then(function(r){
  var w=r.active||r.waiting||r.installing;
  function look(){if(w.state==='activated'){say.textContent='Ready in '+where+'. Switch on flight mode now, then tap the button.';go.hidden=false}else if(w.state==='redundant')no('the phone did not keep the page')}
  w.addEventListener('statechange',look);look();
}).catch(no);`;

const KEPT_SCRIPT = `${WHERE}
var say=document.getElementById('say'),v=document.getElementById('v'),go=document.getElementById('go'),end=document.getElementById('end'),stream=null,done=false;
function tell(t,big){say.textContent=t;say.className=big?'big':''}
function stop(){if(stream)stream.getTracks().forEach(function(t){t.stop()});stream=null;v.srcObject=null;v.hidden=true}
function no(why){if(done)return;done=true;stop();tell('NO in '+where+' ('+why+')',true);go.hidden=false;go.textContent='Try again'}
function online(){return Promise.race([fetch('/health?camera-check='+Date.now(),{cache:'no-store'}).then(function(){return true},function(){return false}),new Promise(function(r){setTimeout(function(){r(false)},5000)})])}
go.onclick=function(){done=false;go.hidden=true;tell('One moment');
  // The camera is asked for inside the tap itself; the internet is looked at beside it.
  var net=online(),cam;
  try{cam=navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'},audio:false})}catch(e){return no('no camera for this page')}
  var late=setTimeout(function(){no('nothing happened for 40 seconds')},40000);
  cam.then(function(s){
    if(done){s.getTracks().forEach(function(t){t.stop()});return}
    stream=s;v.srcObject=s;v.hidden=false;
    return Promise.resolve(v.play()).then(function(){return net}).then(function(on){
      var tries=0;(function look(){
        if(done)return;
        if(v.videoWidth>0&&v.currentTime>0){clearTimeout(late);done=true;
          if(on){stop();tell('There is still internet. Switch on flight mode, switch off Wi-Fi, then tap again.');go.hidden=false;go.textContent='Open the camera'}
          else{tell('YES in '+where,true);go.hidden=false;go.textContent='Do it again'}
          return}
        if(++tries>40){clearTimeout(late);return no('the camera stayed dark')}
        setTimeout(look,250)})()})
  }).catch(function(e){clearTimeout(late);no(e&&e.name||'refused')})};
end.onclick=function(){done=true;stop();navigator.serviceWorker.getRegistration('${CAMERA_CHECK}/').then(function(r){return r?r.unregister():true}).then(function(){tell('Finished. Nothing is left on this phone.');go.hidden=true;end.hidden=true},function(){tell('Could not finish. Tap Finish again.')})};`;

/** The page our server gives: puts the second one on the phone. */
export const cameraCheckStart = () =>
  page('Camera check', `<h1>Camera check</h1><p>This page asks one thing: does the camera open with no signal? No picture is kept or sent.</p><p id="say" role="status">Getting ready</p><a class="b" id="go" href="${CAMERA_CHECK}/kept" hidden>Open the saved page</a>`, START_SCRIPT);

/** The page the phone keeps. */
export const cameraCheckKept = () =>
  page('Camera check', `<h1>Saved page</h1><p id="say" role="status">Flight mode on? Tap the button.</p><video id="v" playsinline muted hidden></video><button id="go">Open the camera</button><button id="end" class="q">Finish</button>`, KEPT_SCRIPT);

/** The small worker: answers the one address, and nothing else. */
export const cameraCheckWorker = () => `const PAGE=${JSON.stringify(cameraCheckKept())};
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('fetch',(e)=>{
  if(new URL(e.request.url).pathname!=='${CAMERA_CHECK}/kept'||e.request.mode!=='navigate')return;
  if(Date.now()>=${CAMERA_CHECK_END}){e.waitUntil(self.registration.unregister());return}
  e.respondWith(new Response(PAGE,{headers:{'content-type':'text/html; charset=utf-8'}}));
});`;
