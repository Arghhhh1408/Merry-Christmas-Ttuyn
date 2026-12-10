'use strict';
const $=id=>document.getElementById(id);
const CONFIG={unlockAt:'2026-12-25T00:00:00+07:00',countdownStart:'2026-12-01T00:00:00+07:00',media:[
 {type:'image',src:'images/image1.png',caption:'Bên biển cùng em'},
 {type:'image',src:'images/image2.png',caption:'Khoảnh khắc của hai đứa'},
 {type:'image',src:'images/image3.png',caption:'Akiiu đáng yêu'},
 {type:'image',src:'images/image4.png',caption:'Một chiếc selfie dễ thương'},
 {type:'video',src:'images/video.mp4',caption:'Video của tụi mình',poster:'images/video-poster.jpg'}
]};
const preview=['localhost','127.0.0.1','[::1]'].includes(location.hostname)&&new URLSearchParams(location.search).get('preview')==='1';
let unlocked=false,started=false,mode='tree',selected=0,handX=.5,rotation=0,stream=null,hands=null,cameraRunning=false,cameraGeneration=0,gestureCandidate='',gestureSince=0,lastGesture='',lastSelection=0;
const stage=document.querySelector('.stage'),photoDialog=$('photoDialog'),cardDialog=$('cardDialog'),music=$('bgMusic');
const now=()=>Date.now(),pad=n=>String(n).padStart(2,'0');
function updateCountdown(){const delta=Date.parse(CONFIG.unlockAt)-now();if(preview||delta<=0){if(!unlocked){unlocked=true;$('countdown').hidden=true;$('experience').hidden=false;$('lockedPill').hidden=true;$('previewFlag').hidden=!preview;$('startHint').hidden=started;$('stageStatus').textContent='CHRISTMAS MAGIC';}return;}
$('days').textContent=Math.ceil(delta/86400000);const seconds=Math.floor(delta/1000);$('exactTime').textContent=`Chính xác: ${Math.floor(seconds/86400)} ngày · ${pad(Math.floor(seconds/3600)%24)} giờ · ${pad(Math.floor(seconds/60)%60)} phút · ${pad(seconds%60)} giây`;$('progressFill').style.width=`${Math.max(0,Math.min(100,100*(now()-Date.parse(CONFIG.countdownStart))/(Date.parse(CONFIG.unlockAt)-Date.parse(CONFIG.countdownStart))))}%`;}
updateCountdown();setInterval(updateCountdown,1000);
let activeVideo=null, resumeBackground=false, musicWanted=false;
function musicUI(){$('musicBtn').setAttribute('aria-pressed',String(!music.paused));$('musicText').textContent=music.paused?'Nhạc nền':'Tắt nhạc';$('musicIcon').textContent=music.paused?'♫':'♪';$('musicBtn').setAttribute('aria-label',music.paused?'Bật nhạc':'Tắt nhạc');}
async function startMusic(){musicWanted=true;if(activeVideo)return;try{await music.play();if(activeVideo||!musicWanted)music.pause();}catch(e){console.warn('Audio:',e);}musicUI();}
music.volume=.65;music.addEventListener('play',musicUI);music.addEventListener('pause',musicUI);$('musicBtn').addEventListener('click',()=>{if(music.paused)startMusic();else{musicWanted=false;music.pause();}});
// Five memories occupy persistent, randomly assigned positions on the rotating tree.
let angleTarget=0, handAnchor=null, filteredX=null, trackingTime=0, lastMotion=0, turnLockUntil=0, drag=null, recent=[];
const dotLayer=$('memoryDots');
const shuffled=CONFIG.media.map((_,i)=>i);
for(let i=shuffled.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];}
const phase=Math.random()*Math.PI*2;
// Shared helix geometry: the decorative bulbs and memory markers use exactly the same curve.
function garlandAt(t){const angle=phase+t*Math.PI*2*5.3,y=-32+t*72,r=(1-t)*31+1.2;return {angle,y,r,x:r*Math.sin(angle),z:r*Math.cos(angle)};}
const memories=shuffled.map((index,i)=>{
 const item=CONFIG.media[index], t=[.55,1.75,2.95,3.15,4.35][i]/5.3, position=garlandAt(t);
 const el=document.createElement('button');el.type='button';el.className='memory-dot';el.setAttribute('aria-label',`Mở ${item.caption}`);
 // Each tiny light follows the same color cycle, offset by one fifth of a cycle.
 el.style.setProperty('--color-delay',`${-i*2.4}s`);
 const light=document.createElement('span');light.className='memory-light';light.setAttribute('aria-hidden','true');el.append(light);dotLayer.append(el);
 const m={index,t,el,...position};
 el.onclick=()=>{if(!started||mode!=='tree')return;selected=index;openPhoto();};return m;
});
let selectedDot=memories[0]; selected=selectedDot.index;
function shortestAngle(a){return Math.atan2(Math.sin(a),Math.cos(a));}
function focusDot(m){angleTarget=rotation+shortestAngle(-m.angle-rotation);turnLockUntil=performance.now()+650;handAnchor=null;filteredX=null;}
function randomDot(){let choices=memories.filter(m=>!recent.includes(m.index)&&m!==selectedDot);if(!choices.length){recent=[];choices=memories.filter(m=>m!==selectedDot);}const m=choices[Math.floor(Math.random()*choices.length)];recent.push(m.index);focusDot(m);}
// Each opening creates a fresh player. Keep the music paused until the video is closed.
function clearLargeMedia(restoreMusic=true){
 const wrap=$('largePhoto'),old=activeVideo,shouldResume=resumeBackground;
 activeVideo=null;resumeBackground=false;
 for(const v of wrap.querySelectorAll('video')){v.pause();try{v.currentTime=0;}catch(e){}v.removeAttribute('src');v.load();}
 wrap.replaceChildren();
 if(old&&restoreMusic&&shouldResume&&musicWanted)startMusic();
}
function renderLargeMedia(){
 const item=CONFIG.media[selected],wrap=$('largePhoto');clearLargeMedia();
 $('largeCaption').textContent=item.caption;
 if(item.type==='image'){const img=new Image();img.alt=item.caption;img.src=item.src;wrap.append(img);return null;}
 const v=document.createElement('video');v.controls=true;v.playsInline=true;v.preload='auto';v.poster=item.poster;v.muted=false;v.volume=1;v.style.cssText='width:100%;height:100%;object-fit:contain';
 resumeBackground=musicWanted||!music.paused;activeVideo=v;music.pause();
 v.addEventListener('play',()=>{if(activeVideo===v){music.pause();$('largeCaption').textContent=item.caption;}else v.pause();});
 v.src=item.src;wrap.append(v);return v;
}
function playVideoFromStart(v){
 if(!v||activeVideo!==v)return;
 try{v.currentTime=0;}catch(e){}
 v.play().catch(e=>{if(activeVideo!==v)return;$('largeCaption').textContent='Bấm ▶ để phát video nếu trình duyệt chặn tự động phát.';console.warn('Video autoplay:',e);});
}
function setMode(next){if(!unlocked||!started)return;mode=next;stage.classList.toggle('heart-mode',next==='heart');stage.classList.toggle('photo-mode',next==='photo');dotLayer.hidden=next!=='tree';$('treeHint').hidden=next!=='tree';$('stageStatus').textContent=({tree:'CHRISTMAS MAGIC',photo:'KỶ NIỆM CỦA TỤI MÌNH',heart:'THIỆP CHO AKIIU'})[next];handAnchor=null;filteredX=null;if(next==='tree'){angleTarget=rotation;if(photoDialog.open){clearLargeMedia();photoDialog.close();}if(cardDialog.open)cardDialog.close();}}
function openPhoto(){if(!unlocked||!started||mode!=='tree'||cardDialog.open)return;angleTarget=rotation;const dot=memories.find(m=>m.index===selected);const r=dot.el.getBoundingClientRect();const dx=r.left+r.width/2-innerWidth/2,dy=r.top+r.height/2-innerHeight/2;photoDialog.style.setProperty('--zoom-x',dx+'px');photoDialog.style.setProperty('--zoom-y',dy+'px');setMode('photo');const v=renderLargeMedia();photoDialog.showModal();playVideoFromStart(v);}
function openCard(){if(!unlocked||!started||!cameraRunning||cardDialog.open)return;if(photoDialog.open){clearLargeMedia();photoDialog.close();}setMode('heart');cardDialog.showModal();}
photoDialog.addEventListener('close',()=>{if(photoDialog.open)return;clearLargeMedia();if(mode==='photo')setMode('tree');});
cardDialog.addEventListener('close',()=>{if(mode==='heart')setMode('tree');});
for(const b of document.querySelectorAll('[data-close]'))b.onclick=()=>$(b.dataset.close).close();
for(const dlg of [photoDialog,cardDialog])dlg.addEventListener('click',e=>{if(e.target===dlg){const r=dlg.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dlg.close();}});
// Optional mouse/touch fallback: directly rotate the sculpture, never a slide.
const surface=$('scene');surface.addEventListener('pointerdown',e=>{if(!started||mode!=='tree')return;drag={x:e.clientX};surface.setPointerCapture(e.pointerId);});
surface.addEventListener('pointermove',e=>{if(!drag||mode!=='tree')return;angleTarget+=(e.clientX-drag.x)*.012;drag.x=e.clientX;lastMotion=performance.now();});
for(const event of ['pointerup','pointercancel','lostpointercapture'])surface.addEventListener(event,()=>drag=null);
window.addEventListener('keydown',e=>{if(!started||mode!=='tree')return;if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();angleTarget+=(e.key==='ArrowRight'?1:-1)*.38;lastMotion=performance.now();}});
const MP='https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240/';
let mpLoad=null;
function loadMediaPipe(){if(window.Hands)return Promise.resolve();if(mpLoad)return mpLoad;mpLoad=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=MP+'hands.js';s.crossOrigin='anonymous';s.onload=()=>window.Hands?resolve():reject(new Error('MediaPipe không khởi tạo được'));s.onerror=()=>{s.remove();reject(new Error('Không tải được thư viện nhận diện'));};document.head.append(s);}).catch(e=>{mpLoad=null;throw e;});return mpLoad;}
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const palm=h=>Math.max(.025,(dist(h[0],h[9])+dist(h[5],h[17]))/2);
function isHeart(a,b){const scale=(palm(a)+palm(b))/2;const ix=dist(a[8],b[8]),th=dist(a[4],b[4]);const indexY=(a[8].y+b[8].y)/2,thumbY=(a[4].y+b[4].y)/2;const wristGap=dist(a[0],b[0]);return ix<.67*scale&&th<.72*scale&&thumbY-indexY>.32*scale&&wristGap>1.1*scale&&dist(a[8],a[4])>.40*scale&&dist(b[8],b[4])>.40*scale;}
function classify(hs){if(hs.length===2&&isHeart(hs[0],hs[1]))return 'heart';if(!hs.length)return 'none';if(hs.length>1)return 'none';const h=hs[0],p=palm(h),fingers=[[8,6],[12,10],[16,14],[20,18]];const extended=fingers.filter(([tip,pip])=>dist(h[tip],h[0])>dist(h[pip],h[0])+p*.20).length;const pinch=dist(h[4],h[8])/p;handX=1-h[9].x;if(pinch<.38&&extended>=1)return 'pinch';if(extended===0&&fingers.every(([tip])=>dist(h[tip],h[9])<p*1.18))return 'fist';if(extended===4&&pinch>.50)return 'open';return 'move';}
const gestureNames={heart:'🫶 Trái tim',pinch:'👌 Khám phá đốm sáng',fist:'✊ Trở về cây thông',open:'✋ Mở kỷ niệm',move:'↔ Xoay cây thông',none:'Đang tìm bàn tay…'};
function handleHands(results){if(!cameraRunning||!unlocked||!started)return;const hs=results.multiHandLandmarks||[],g=classify(hs),t=performance.now();$('trackingLabel').textContent=gestureNames[g];
 if(g==='move'&&mode==='tree'&&t>=turnLockUntil){if(handAnchor===null||t-trackingTime>250){filteredX=handX;handAnchor=handX;}else{const dt=Math.max(8,t-trackingTime);filteredX+=(handX-filteredX)*(1-Math.exp(-dt/85));const delta=filteredX-handAnchor;if(Math.abs(delta)>.0015){angleTarget+=delta*10;handAnchor=filteredX;lastMotion=t;}}trackingTime=t;}else{handAnchor=null;filteredX=null;}
 if(g!==gestureCandidate){gestureCandidate=g;gestureSince=t;return;}if(t-gestureSince<(g==='heart'?480:g==='open'?320:240))return;
 if(g==='none'||g==='move'){lastGesture='';return;}if(g===lastGesture)return;lastGesture=g;
 if(g==='fist'){if(mode!=='tree')setMode('tree');return;}if(g==='heart'){openCard();return;}if(mode!=='tree')return;if(g==='pinch'){randomDot();return;}if(g==='open'){selected=selectedDot.index;openPhoto();}}
function stopCamera(){cameraGeneration++;cameraRunning=false;if(stream){stream.getTracks().forEach(t=>t.stop());stream=null;}$('video').srcObject=null;$('cameraBox').hidden=true;gestureCandidate='';lastGesture='';$('cameraBtn').disabled=false;$('cameraBtn').innerHTML='<span>✧</span> Cùng xem cây thông nha!!';$('cameraStatus').textContent='Camera đã tắt · kéo cây thông và bấm đốm sáng để xem.';}
async function startCamera(){if(!unlocked)return;if(cameraRunning){stopCamera();return;}if(!started){started=true;$('gestureGuide').hidden=false;$('startHint').hidden=true;setMode('tree');focusDot(memories[0]);}if(music.paused)startMusic();if(!navigator.mediaDevices?.getUserMedia){$('cameraStatus').textContent='Camera cần HTTPS hoặc localhost. Em vẫn có thể kéo cây thông và bấm đốm sáng.';return;}const generation=++cameraGeneration;$('cameraBtn').disabled=true;$('cameraStatus').textContent='Đang xin quyền camera và tải phép màu…';try{const incoming=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:'user',width:{ideal:640},height:{ideal:480}}});if(generation!==cameraGeneration){incoming.getTracks().forEach(t=>t.stop());return;}stream=incoming;await loadMediaPipe();if(generation!==cameraGeneration)return;const video=$('video');video.srcObject=stream;await video.play();if(generation!==cameraGeneration)return;if(!hands){hands=new window.Hands({locateFile:f=>MP+f});hands.setOptions({maxNumHands:2,modelComplexity:1,minDetectionConfidence:.60,minTrackingConfidence:.60});hands.onResults(handleHands);}cameraRunning=true;$('cameraBox').hidden=false;$('cameraBtn').disabled=false;$('cameraBtn').innerHTML='<span>◉</span> Tắt camera';$('cameraStatus').textContent='Camera đang bật · thả lỏng tay để xoay, xòe tay để mở kỷ niệm.';let lastFrame=0;const loop=async t=>{if(!cameraRunning||generation!==cameraGeneration)return;if(t-lastFrame>=42&&video.readyState>=2){lastFrame=t;try{await hands.send({image:video});}catch(e){console.warn(e);if(generation===cameraGeneration){stopCamera();$('cameraStatus').textContent='Không khởi tạo được nhận diện. Hãy thử bật lại camera.';}return;}}requestAnimationFrame(loop);};requestAnimationFrame(loop);}catch(e){if(generation!==cameraGeneration)return;stopCamera();$('cameraStatus').textContent='Không bật được camera. Kiểm tra quyền truy cập và mạng. Em vẫn có thể kéo cây thông và bấm đốm sáng.';console.warn(e);}}
$('cameraBtn').onclick=startCamera;window.addEventListener('pagehide',()=>{clearLargeMedia(false);music.pause();stopCamera();});
// Canvas 2D renderer projects a rotating 3D particle sculpture without WebGL.
const canvas=$('scene'),ctx=canvas.getContext('2d'),snow=$('snow'),sc=snow.getContext('2d');let W=1,H=1,SW=1,SH=1,dpr=1,sdpr=1;const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const rand=(a,b)=>a+Math.random()*(b-a);const TAU=Math.PI*2;
const palette=['#0d613a','#147847','#1b8b50','#239d59','#32b66b','#67d58d','#b0efc0'];
const particles=[];const count=reduced?950:2000;
function heartPoint(){const a=rand(0,TAU),f=Math.sqrt(Math.random());return [16*Math.sin(a)**3*2.0*f,(13*Math.cos(a)-5*Math.cos(2*a)-2*Math.cos(3*a)-Math.cos(4*a))*2.0*f+4,rand(-5,5)];}
for(let i=0;i<count;i++){const t=Math.random(),y=-32+t*72,theta=rand(0,TAU),maxR=(1-t)*31+1.0,tiers=.82+.18*Math.cos(t*TAU*4),r=maxR*tiers*(.6+.4*Math.sqrt(Math.random()));const tree=[Math.cos(theta)*r,y,Math.sin(theta)*r];const a=rand(0,TAU),v=rand(-1,1),rr=rand(20,64),h=Math.sqrt(1-v*v);const explode=[rr*h*Math.cos(a),rr*v,rr*h*Math.sin(a)];particles.push({tree,explode,heart:heartPoint(),x:tree[0],y:tree[1],z:tree[2],r:rand(.24,.8),phase:rand(0,TAU),color:palette[Math.floor(rand(0,palette.length))],kind:i%21===0?'ornament':'light'});}
// Warm champagne-gold fairy lights, following the same helix as the memories.
const ribbonCount=reduced?300:600;
for(let i=0;i<ribbonCount;i++){const t=i/(ribbonCount-1),g=garlandAt(t),tree=[g.x,g.y,g.z];particles.push({tree,explode:[rand(-55,55),rand(-48,48),rand(-40,40)],heart:heartPoint(),x:tree[0],y:tree[1],z:tree[2],r:rand(.27,.45),phase:rand(0,TAU),color:['#ffd080','#ffe4ad','#f2b85d','#fff2cf'][i%4],kind:'ribbon'});}
const flakes=Array.from({length:reduced?22:90},()=>({x:Math.random(),y:Math.random(),r:rand(1,3.3),v:rand(.012,.036),phase:rand(0,TAU)}));
const stars=Array.from({length:70},()=>({x:Math.random(),y:Math.random(),r:rand(.45,1.7),phase:rand(0,TAU)}));
const gifts=[[-27,-35,7,12,'#ed8aac','#fff2f6'],[-16,-40,16,11,'#d94470','#ffd0df'],[21,-37,9,16,'#fae2e9','#d14c74'],[31,-36,4,10,'#e65f89','#fff4f6'],[8,-41,19,8,'#eea7bd','#fff3f5'],[-4,-38,10,13,'#f8d7e3','#c52e58']];
// The original V11 five-point silhouette, with a narrow solid gold edge.
const starOutline=Array.from({length:10},(_,j)=>{const a=Math.PI/2-j*Math.PI/5,r=5.3*(j%2?.43:1);return [Math.cos(a)*r,44+Math.sin(a)*r];});
const starDepth=.55;
function resize(){const b=canvas.getBoundingClientRect();W=Math.max(1,b.width);H=Math.max(1,b.height);dpr=Math.min(devicePixelRatio||1,2);canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);SW=innerWidth;SH=innerHeight;sdpr=Math.min(devicePixelRatio||1,2);snow.width=Math.round(SW*sdpr);snow.height=Math.round(SH*sdpr);sc.setTransform(sdpr,0,0,sdpr,0,0);}
new ResizeObserver(resize).observe(stage);window.addEventListener('resize',resize);resize();
function drawRotatingStar(project,scale){
 const [x,y]=project(0,44,0),r=scale*5.3;
 const grd=ctx.createRadialGradient(x,y,0,x,y,r*3);grd.addColorStop(0,'#ffda65bb');grd.addColorStop(1,'#ffbf2400');ctx.fillStyle=grd;ctx.fillRect(x-r*3,y-r*3,r*6,r*6);
 const front=starOutline.map(([x,y])=>project(x,y,starDepth));
 const back=starOutline.map(([x,y])=>project(x,y,-starDepth));
 const faces=[{points:front,kind:'face'},{points:back,kind:'face'}];
 for(let i=0;i<10;i++){const j=(i+1)%10;faces.push({points:[front[i],front[j],back[j],back[i]],kind:'edge',shade:i%2?'#bb7610':'#e8ae2f'});}
 // Painter order and back-face culling keep the concave star solid even edge-on.
 const avgDepth=f=>f.points.reduce((sum,p)=>sum+p[2],0)/f.points.length;
 const area=pts=>pts.reduce((sum,p,i)=>{const q=pts[(i+1)%pts.length];return sum+p[0]*q[1]-q[0]*p[1];},0);
 // Only the nearer broad face is needed; edge faces are drawn in depth order.
 const near=avgDepth(faces[0])>=avgDepth(faces[1])?faces[0]:faces[1];
 const edges=faces.slice(2); // choose outward-facing sides based on projected winding
 const visible=edges.filter(f=>area(f.points)<-0.001);
 const gold=ctx.createLinearGradient(x-r,y-r,x+r,y+r);gold.addColorStop(0,'#fff6ac');gold.addColorStop(.45,'#ffd747');gold.addColorStop(1,'#e7a21b');
 for(const f of [...visible,near].sort((a,b)=>avgDepth(a)-avgDepth(b))){ctx.beginPath();f.points.forEach((p,j)=>j?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.closePath();ctx.fillStyle=f.kind==='face'?gold:f.shade;ctx.fill();ctx.strokeStyle=f.kind==='face'?'#fff1a0':'#e8ad39';ctx.lineWidth=f.kind==='face'?1:.5;ctx.stroke();}
}
function gift(x,y,s,c,ribbon){const w=s,h=s*.82,depth=s*.24;ctx.save();ctx.translate(x,y);ctx.fillStyle='#2b0b25';ctx.globalAlpha=.32;ctx.beginPath();ctx.ellipse(4,5,w*.72,h*.18,0,0,TAU);ctx.fill();ctx.globalAlpha=1;ctx.fillStyle=c;ctx.fillRect(-w/2,-h,w,h);ctx.fillStyle='#5c1b43';ctx.globalAlpha=.22;ctx.beginPath();ctx.moveTo(w/2,-h);ctx.lineTo(w/2+depth,-h-depth*.55);ctx.lineTo(w/2+depth,-depth*.55);ctx.lineTo(w/2,0);ctx.closePath();ctx.fill();ctx.globalAlpha=1;ctx.fillStyle=c;ctx.beginPath();ctx.moveTo(-w/2,-h);ctx.lineTo(-w/2+depth,-h-depth*.55);ctx.lineTo(w/2+depth,-h-depth*.55);ctx.lineTo(w/2,-h);ctx.closePath();ctx.fill();ctx.fillStyle='#fff';ctx.globalAlpha=.22;ctx.fill();ctx.globalAlpha=1;ctx.fillStyle=ribbon;ctx.fillRect(-w*.085,-h,w*.17,h);ctx.fillRect(-w/2,-h*.60,w,h*.16);ctx.strokeStyle=ribbon;ctx.lineWidth=Math.max(1,s*.045);ctx.beginPath();ctx.moveTo(0,-h);ctx.bezierCurveTo(-w*.7,-h-s*.4,-w*.5,-h-s*.56,0,-h);ctx.bezierCurveTo(w*.5,-h-s*.56,w*.7,-h-s*.4,0,-h);ctx.stroke();ctx.restore();}
let last=performance.now();function frame(t){const dt=Math.min(.035,Math.max(0,(t-last)/1000));last=t;const time=t/1000;ctx.clearRect(0,0,W,H);const scale=Math.min(W/110,H/123),cx=W/2,cy=H*.46;
for(const s of stars){ctx.globalAlpha=.15+.42*(.5+.5*Math.sin(time*1.4+s.phase));ctx.fillStyle='#ffe7f0';ctx.beginPath();ctx.arc(s.x*W,s.y*H,s.r,0,TAU);ctx.fill();}ctx.globalAlpha=1;
const target=mode==='heart'?'heart':'tree';const blend=1-Math.exp(-dt*4.5);if(!started&&!reduced){angleTarget+=dt*.24;}if(mode==='tree')rotation+=(angleTarget-rotation)*(1-Math.exp(-dt*9));else if(mode==='heart')rotation+=shortestAngle(-rotation)*blend;
const cos=Math.cos(rotation),sin=Math.sin(rotation),project=(x,y,z)=>{const xx=x*cos+z*sin,zz=z*cos-x*sin,p=120/(120-zz*.55);return [cx+xx*scale*p,cy-y*scale*p,zz,p];};
const ground=project(0,-40,0);const glow=ctx.createRadialGradient(cx,ground[1],0,cx,ground[1],scale*45);glow.addColorStop(0,'#8cf0a639');glow.addColorStop(1,'#8cf0a600');ctx.fillStyle=glow;ctx.save();ctx.translate(cx,ground[1]);ctx.scale(1,.32);ctx.translate(-cx,-ground[1]);ctx.fillRect(cx-scale*48,ground[1]-scale*48,scale*96,scale*96);ctx.restore();
const visible=[];for(const p of particles){const dst=p[target];p.x+=(dst[0]-p.x)*blend;p.y+=(dst[1]-p.y)*blend;p.z+=(dst[2]-p.z)*blend;const q=project(p.x,p.y,p.z);visible.push({p,q});}visible.sort((a,b)=>a.q[2]-b.q[2]);
for(const {p,q} of visible){const [x,y,z,ps]=q,tw=reduced?.85:.68+.32*Math.sin(time*2.5+p.phase),r=Math.max(.7,p.r*scale*ps);ctx.globalAlpha=(mode==='album'?.35:1)*(.52+.48*tw)*(.68+.32*(z+65)/130);ctx.fillStyle=p.color;if(p.kind==='ornament'){ctx.beginPath();ctx.arc(x,y,r*2.3,0,TAU);ctx.fill();ctx.fillStyle='#c5f5d4';ctx.globalAlpha*=.65;ctx.beginPath();ctx.arc(x-r*.6,y-r*.6,r*.57,0,TAU);ctx.fill();}else{ctx.beginPath();ctx.arc(x,y,r*(p.kind==='ribbon'?1.2:1),0,TAU);ctx.fill();if(p.kind==='ribbon'&&p.phase>5.8){ctx.globalAlpha*=.22;ctx.beginPath();ctx.arc(x,y,r*3.1,0,TAU);ctx.fill();}}}ctx.globalAlpha=1;
if(mode==='album'){for(let i=0;i<gifts.length;i++){const a=i*TAU/gifts.length+time*.22;const gx=cx+Math.cos(a)*W*.37,gy=cy+Math.sin(a)*H*.30;ctx.globalAlpha=.7;gift(gx,gy,scale*4.8,gifts[i][4],gifts[i][5]);}ctx.globalAlpha=1;}
if(mode!=='heart'){drawRotatingStar(project,scale);for(const [gx,gy,gz,s,c,rb] of gifts){const [px,py]=[cx+gx*scale,cy-gy*scale+gz*.12*scale];gift(px,py,s*scale*.75,c,rb);}}
// The memories are attached to the tree surface, not a horizontal carousel.
if(started&&mode==='tree'){
 const projected=memories.map(m=>({m,q:project(m.x,m.y,m.z)}));
 const best=projected.reduce((a,b)=>b.q[2]/b.m.r>a.q[2]/a.m.r?b:a);
 const old=projected.find(v=>v.m===selectedDot);
 if(!old||best.q[2]/best.m.r>old.q[2]/old.m.r+.075){selectedDot=best.m;selected=best.m.index;}
 for(const {m,q} of projected){const [x,y,z,ps]=q,depth=z/m.r,front=m===selectedDot;
  m.el.style.left=x+'px';m.el.style.top=y+'px';m.el.style.setProperty('--particle-size',`${Math.max(1.4,scale*ps*1.1).toFixed(2)}px`);m.el.style.opacity=String(depth<-.12?.0:.6+.4*Math.max(0,depth));m.el.style.zIndex=String(20+Math.round(depth*10));m.el.classList.toggle('is-front',front);m.el.style.pointerEvents=depth<-.12?'none':'auto';m.el.tabIndex=depth<-.12?-1:0;
 }
}
if(unlocked&&!started)ctx.clearRect(0,0,W,H);
sc.clearRect(0,0,SW,SH);for(const f of flakes){if(!reduced){f.y+=f.v*dt;f.x+=Math.sin(time*.5+f.phase)*dt*.004;if(f.y>1.02){f.y=-.02;f.x=Math.random();}if(f.x>1.03)f.x=-.03;if(f.x<-.03)f.x=1.03;}sc.globalAlpha=.3+f.r*.16;sc.fillStyle='#fff';sc.beginPath();sc.arc(f.x*SW,f.y*SH,f.r,0,TAU);sc.fill();}sc.globalAlpha=1;requestAnimationFrame(frame);}
requestAnimationFrame(frame);
