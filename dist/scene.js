import * as THREE from './vendor/three.module.js';
import {createCharacter} from './character.js';
import {createPortal} from './portal.js';

const clamp01=v=>THREE.MathUtils.clamp(v,0,1);
const ease=v=>{const t=clamp01(v);return t*t*(3-2*t);};
const phase=(t,start,end)=>ease((t-start)/(end-start));
const angle=v=>Math.atan2(Math.sin(v),Math.cos(v));

/** Art-directed joint animation and damped coat response; not a full physics
 * solver. Rendering sleeps when the character and camera have settled.
 */
export function createScene(container,options={}) {
  const scene=new THREE.Scene(),renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'});
  const mobile=matchMedia('(max-width:900px)').matches;
  renderer.setPixelRatio(Math.min(devicePixelRatio,mobile?1.5:1.75));
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.localClippingEnabled=true;
  renderer.setClearColor(0x000000,0);container.replaceChildren(renderer.domElement);
  const canvas=renderer.domElement;canvas.tabIndex=0;canvas.setAttribute('role','img');canvas.setAttribute('aria-label',container.getAttribute('aria-label')||'Interactive character');
  const camera=new THREE.PerspectiveCamera(34,1,.035,50);
  const character=createCharacter();scene.add(character.group);
  const portal=createPortal();scene.add(portal.group);
  scene.add(new THREE.HemisphereLight(0xe8eef6,0x9b9290,2.15));
  const key=new THREE.DirectionalLight(0xfff0df,2.6);key.position.set(-3.5,7,5);key.castShadow=true;
  key.shadow.mapSize.set(mobile?1024:2048,mobile?1024:2048);key.shadow.camera.left=-2.5;key.shadow.camera.right=2.5;key.shadow.camera.top=4;key.shadow.camera.bottom=-1;
  key.shadow.camera.near=.5;key.shadow.camera.far=15;key.shadow.bias=-.00025;key.shadow.normalBias=.017;key.shadow.radius=4;scene.add(key);
  const fill=new THREE.DirectionalLight(0xc8def4,1.55);fill.position.set(4,3,4);scene.add(fill);
  const rim=new THREE.DirectionalLight(0xfff8ed,2.0);rim.position.set(2,4,-3);scene.add(rim);
  character.rig?.head?.traverse(o=>{if(o.isMesh){o.receiveShadow=false;o.castShadow=false;}});
  const portalLight=new THREE.PointLight(0xa3cbd9,0,4,2);portalLight.position.set(0,1.8,-.1);scene.add(portalLight);
  const shadowCanvas=document.createElement('canvas');shadowCanvas.width=shadowCanvas.height=128;
  const sc=shadowCanvas.getContext('2d'),gradient=sc.createRadialGradient(64,64,3,64,64,64);
  gradient.addColorStop(0,'rgba(25,27,35,.25)');gradient.addColorStop(.35,'rgba(25,27,35,.12)');gradient.addColorStop(1,'rgba(25,27,35,0)');sc.fillStyle=gradient;sc.fillRect(0,0,128,128);
  const shadowMap=new THREE.CanvasTexture(shadowCanvas),contactMat=new THREE.MeshBasicMaterial({map:shadowMap,transparent:true,depthWrite:false}),contactGeo=new THREE.PlaneGeometry(1.8,1.12);
  const contact=new THREE.Mesh(contactGeo,contactMat);contact.rotation.x=-Math.PI/2;contact.position.y=.004;scene.add(contact);
  const groundGeo=new THREE.PlaneGeometry(12,12),groundMat=new THREE.ShadowMaterial({opacity:.065}),ground=new THREE.Mesh(groundGeo,groundMat);
  ground.rotation.x=-Math.PI/2;ground.position.y=-.006;ground.receiveShadow=true;ground.visible=false;scene.add(ground);
  const home={yaw:.055,pitch:.025,distance:6.9,target:new THREE.Vector3(0,1.77,0)};
  const current={...home,target:home.target.clone()};let desired={...home,target:home.target.clone()};
  let reduced=!!options.reducedMotion,interactive=true,selected=null,hovered=null,disposed=false,contextLost=false,ready=false,frame=0,last=0;
  let snapshot=null,pointer=null,intro=null,focusMotion=null,viewShift=0,desiredViewShift=0,occlusion=null,introEverStarted=false,introSuppressed=false;
  let cloth=0,clothVelocity=0,lastBodyVelocity=0,introPhase='uninitialized';
  const raycaster=new THREE.Raycaster(),ndc=new THREE.Vector2();
  const rest=new Map();Object.values(character.rig||{}).flat().forEach(node=>{if(node?.rotation)rest.set(node,node.userData.restRotation?.clone()||new THREE.Vector3(node.rotation.x,node.rotation.y,node.rotation.z));});
  const clipPlane=new THREE.Plane(new THREE.Vector3(0,0,1),.435),characterMaterials=new Set();
  character.group.traverse(o=>{if(o.isMesh){for(const m of Array.isArray(o.material)?o.material:[o.material])characterMaterials.add(m);}});
  const armMeshes=new Set(),armBones=new Set(),bodyEntries=[],revealMaterials=new Map();
  for(const arm of [character.rig?.leftArm,character.rig?.rightArm])arm?.traverse(o=>{if(o.isMesh)armMeshes.add(o);if(o.isBone)armBones.add(o);});
  // Skinned sleeves live at CharacterRoot, not beneath their shoulder bones.
  // Include meshes driven by those bones so the visible reaching hands retain
  // their sleeves while the torso is still hidden inside the opening.
  character.group.traverse(o=>{if(o.isSkinnedMesh&&o.skeleton.bones.some(bone=>armBones.has(bone)))armMeshes.add(o);});
  function revealMaterial(original){if(!revealMaterials.has(original)){const clone=original.clone();clone.transparent=true;clone.opacity=0;clone.depthWrite=original.depthWrite;revealMaterials.set(original,clone);characterMaterials.add(clone);}return revealMaterials.get(original);}
  character.group.traverse(o=>{if(o.isMesh&&!armMeshes.has(o)){const original=o.material;bodyEntries.push({mesh:o,original,visible:o.visible,fading:Array.isArray(original)?original.map(revealMaterial):revealMaterial(original)});}});
  function bodyReveal(value){
    revealMaterials.forEach((clone,original)=>{clone.opacity=original.opacity*value;});
    bodyEntries.forEach(entry=>{entry.mesh.visible=entry.visible&&value>.001;entry.mesh.material=value>=.999?entry.original:entry.fading;});
  }
  function clipping(value){characterMaterials.forEach(m=>{m.clippingPlanes=value?[clipPlane]:[];m.needsUpdate=true;});}
  function state(){return {...current,target:current.target.clone()};}
  function setState(dst,src){dst.yaw=src.yaw;dst.pitch=src.pitch;dst.distance=src.distance;dst.target.copy(src.target);}
  function blendState(dst,a,b,t){dst.yaw=a.yaw+angle(b.yaw-a.yaw)*t;dst.pitch=THREE.MathUtils.lerp(a.pitch,b.pitch,t);dst.distance=THREE.MathUtils.lerp(a.distance,b.distance,t);dst.target.copy(a.target).lerp(b.target,t);}
  function schedule(){if(!frame&&!disposed&&!contextLost&&!document.hidden)frame=requestAnimationFrame(draw);}
  function emitIntroPhase(value){if(value!==introPhase){introPhase=value;options.onIntroPhase?.(value);}}
  function homeDistance(){const aspect=container.clientWidth/Math.max(1,container.clientHeight);return Math.max(7.15,3.65/aspect);}
  function pose(node,x=0,y=0,z=0){if(!node)return;const r=rest.get(node);if(r)node.rotation.set(r.x+x,r.y+y,r.z+z);}
  function resetPose(){rest.forEach((r,node)=>node.rotation.set(r.x,r.y,r.z));character.group.position.set(0,0,0);character.group.rotation.set(0,0,0);character.group.scale.set(1,1,1);cloth=clothVelocity=lastBodyVelocity=0;contact.scale.set(1,1,1);contactMat.opacity=1;groundMat.opacity=.065;}
  function animatePose(t,dt){
    const rig=character.rig||{},reach=phase(t,.55,1.6),pull=phase(t,1.65,2.8),leap=phase(t,2.98,3.9),release=phase(t,3.03,3.65),settle=phase(t,4.02,5.65);
    const arms=(1-release),pullAngle=pull*1.40;
    pose(rig.leftArm,-reach*1.12*arms,reach*.05*arms,(-reach*.25+pullAngle)*arms);
    pose(rig.rightArm,-reach*1.12*arms,-reach*.05*arms,-(-reach*.25+pullAngle)*arms);
    pose(rig.leftForearm,-reach*.52*arms,0,pull*.13*arms);pose(rig.rightForearm,-reach*.52*arms,0,-pull*.13*arms);
    const flight=clamp01((t-3.05)/1.0),inAir=t>=3.05&&t<4.05;
    // A one-second ballistic arc with a 0.52 world-unit peak.
    const jump=inAir?2.08*flight*(1-flight):0;
    const landedFor=t-4.05;
    const landing=landedFor<0?0:landedFor<.14?ease(landedFor/.14):1-ease((landedFor-.14)/.54);
    // Resolve the landing through the hip, knee and ankle instead of scaling
    // the whole body. These linked angles keep each ankle directly below its
    // resting hip: L1*sin(hip) + L2*sin(hip+knee) = 0. The root then follows
    // the shortened leg height, leaving both soles on the floor throughout
    // compression and recovery. Ankle compensation keeps the shoes level.
    const thighLength=rig.leftKnee?.position.length()||.73,shinLength=rig.leftFoot?.position.length()||.58;
    const hip=-.40*landing,shin=Math.asin(THREE.MathUtils.clamp(-thighLength*Math.sin(hip)/shinLength,-1,1));
    const knee=shin-hip,ankle=-shin;
    const crouch=thighLength*(Math.cos(hip)-1)+shinLength*(Math.cos(shin)-1);
    const airFold=Math.sin(flight*Math.PI);
    // As the elbows spread, the chest follows slightly toward the opening;
    // the fingertips stay in front of the tear instead of clipping away.
    character.group.position.set(0,jump+crouch,-.94+pull*.20+phase(t,2.96,4.05)*.74);
    character.group.rotation.x=-.08*airFold*(1-settle);
    pose(rig.leftLeg,-.28*airFold+hip,0,.028*airFold);
    pose(rig.rightLeg,.16*airFold+hip,0,-.025*airFold);
    pose(rig.leftKnee,.65*airFold+knee);pose(rig.rightKnee,.52*airFold+knee);
    pose(rig.leftFoot,-.37*airFold+ankle);pose(rig.rightFoot,-.68*airFold+ankle);
    pose(rig.head,.03*reach*(1-release)-.025*landing,0,-.022*reach*(1-settle));
    const velocity=inAir?2.08*(1-2*flight):0,accel=(velocity-lastBodyVelocity)/Math.max(dt,.008);lastBodyVelocity=velocity;
    const target=THREE.MathUtils.clamp(-velocity*.085-accel*.004,-.15,.19);
    clothVelocity+=(target-cloth)*68*dt-clothVelocity*12*dt;cloth+=clothVelocity*dt;
    (rig.coatPanels||[]).forEach((node,i)=>pose(node,cloth,0,Math.sin(flight*Math.PI)*(i?-.025:.025)));
    contact.scale.setScalar(1+jump*.3);contactMat.opacity=(.25+.75*leap)*(1-jump*.65);groundMat.opacity=.065*leap;
  }
  function finishIntro(notify=true){
    const was=!!intro;intro=null;resetPose();clipping(false);bodyReveal(1);portal.update({opening:0,opacity:0});portalLight.intensity=0;
    renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
    desired={...home,target:home.target.clone()};setState(current,desired);canvas.style.cursor='grab';last=0;
    emitIntroPhase('idle');if(notify&&(was||!introEverStarted)){introEverStarted=true;options.onIntroEnd?.();}schedule();
  }
  function cancelFocus(){if(focusMotion){const active=focusMotion;focusMotion=null;active.resolve(false);}options.onTransitionProgress?.(0);}
  function playIntro(){
    if(disposed||contextLost)return;
    cancelPointer();cancelFocus();snapshot=null;selected=null;resetPose();setHighlight();
    options.onIntroStart?.();introEverStarted=true;emitIntroPhase('opening');
    if(reduced){intro={time:0};finishIntro();return;}
    clipping(true);bodyReveal(0);renderer.shadowMap.autoUpdate=true;intro={time:0,revealed:false};character.group.position.z=-.94;contactMat.opacity=0;groundMat.opacity=0;
    current.yaw=desired.yaw=-.085;current.pitch=desired.pitch=.018;current.distance=desired.distance=Math.max(home.distance*.85,5.8);current.target.set(0,1.93,-.15);desired.target.copy(current.target);
    portal.update({opening:.002,opacity:0});schedule();
  }
  function stepIntro(dt){
    intro.time+=dt;const t=intro.time;emitIntroPhase(t<.55?'opening':t<1.65?'reach':t<3.05?'tear':t<4.05?'jump':'land');animatePose(t,dt);
    // Retreat the black throat behind the complete head and chest before
    // revealing them. No clipping plane ever travels through a visible face.
    if(t>=2.12&&!intro.revealed){intro.revealed=true;clipping(false);}
    bodyReveal(phase(t,2.12,2.76));
    const opening=.008+phase(t,.05,.65)*.045+phase(t,1.25,2.85)*.947;
    const closing=1-phase(t,4.32,5.7),opacity=phase(t,0,.4)*(1-phase(t,4.65,5.85));
    portal.update({opening:opening*closing,opacity,time:t,depth:phase(t,1.90,2.12)});portalLight.intensity=1.1*opacity;
    // Pull back before takeoff, and follow half the vertical displacement.
    // The head and both soles remain in frame throughout the visible landing.
    const pullback=phase(t,2.70,4.25);
    current.yaw=THREE.MathUtils.lerp(-.085,home.yaw,pullback);current.pitch=home.pitch;current.distance=THREE.MathUtils.lerp(Math.max(home.distance*.85,5.8),home.distance,pullback);
    current.target.set(0,THREE.MathUtils.lerp(1.93,home.target.y,pullback)+character.group.position.y*.5,THREE.MathUtils.lerp(-.15,0,pullback));setState(desired,current);
    if(t>=5.9)finishIntro();
  }
  function stepFocus(dt){
    const f=focusMotion;f.time+=dt;
    if(reduced){setState(current,f.close);setState(desired,f.close);options.onTransitionProgress?.(1);focusMotion=null;f.resolve(true);return;}
    if(f.time<f.alignDuration){blendState(current,f.start,f.align,ease(f.time/f.alignDuration));options.onTransitionProgress?.(0);}
    else{
      const elapsed=f.time-f.alignDuration,p=clamp01(elapsed/f.pushDuration);
      blendState(current,f.align,f.close,ease(p));
      // Give the actual stitches a sharp close-up before the interface blends
      // in. Blur never begins while the selected embroidery is still tiny.
      const dissolve=ease((elapsed-f.pushDuration-.16)/.36);
      current.distance-=.08*dissolve;options.onTransitionProgress?.(dissolve);
    }
    setState(desired,current);
    if(f.time>=f.alignDuration+f.pushDuration+.52){focusMotion=null;f.resolve(true);}
  }
  function draw(time){
    frame=0;if(disposed||contextLost||document.hidden)return;const dt=last?Math.min((time-last)/1000,.034):.016;last=time;
    if(!ready){ready=true;options.onReady?.();if(options.intro!==false&&!reduced&&!introSuppressed)playIntro();else finishIntro();}
    let error=0;
    if(intro)stepIntro(dt);else if(focusMotion)stepFocus(dt);else{const k=reduced?1:1-Math.exp(-dt*9),dy=angle(desired.yaw-current.yaw);current.yaw+=dy*k;current.pitch+=(desired.pitch-current.pitch)*k;current.distance+=(desired.distance-current.distance)*k;current.target.lerp(desired.target,k);error=Math.abs(dy)+Math.abs(desired.pitch-current.pitch)+Math.abs(desired.distance-current.distance)+current.target.distanceTo(desired.target);if(error<=.0003)setState(current,desired);}
    const vk=reduced?1:1-Math.exp(-dt*9);viewShift+=(desiredViewShift-viewShift)*vk;const w=container.clientWidth,h=container.clientHeight;
    if(Math.abs(viewShift)>.2)camera.setViewOffset(w,h,0,viewShift,w,h);else camera.clearViewOffset();
    const horizontal=current.distance*Math.cos(current.pitch);
    camera.position.set(current.target.x+horizontal*Math.sin(current.yaw),current.target.y+current.distance*Math.sin(current.pitch),current.target.z+horizontal*Math.cos(current.yaw));camera.lookAt(current.target);
    renderer.render(scene,camera);if(intro||focusMotion||error>.0003||Math.abs(desiredViewShift-viewShift)>.1)schedule();else last=0;
  }
  function resize(){
    if(disposed||contextLost)return;const w=container.clientWidth,h=container.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();home.distance=homeDistance();
    if(!snapshot&&!intro&&!focusMotion)desired.distance=home.distance;
    const rect=container.getBoundingClientRect(),available=occlusion?Math.max(75,Math.min(h,occlusion.top-rect.top)):h;desiredViewShift=occlusion?(h-available)*.5:0;schedule();
  }
  const observer=new ResizeObserver(resize);observer.observe(container);resize();
  function canInteract(){return interactive&&!intro&&!focusMotion&&!disposed&&!contextLost;}
  function firstVisibleHit(hits){return hits.find(hit=>{const m=hit.object.material;return !(m?.transparent&&m.opacity<.15);});}
  function contentId(object){while(object&&object!==character.group){if(object.userData.contentId)return object.userData.contentId;object=object.parent;}return null;}
  function pick(e){
    const rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height)return null;ndc.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);raycaster.setFromCamera(ndc,camera);
    const hit=firstVisibleHit(raycaster.intersectObject(character.group,true));if(!hit)return null;
    const exact=contentId(hit.object);if(exact)return exact;
    // Small stitches get a 44-CSS-pixel touch target, but only over actual
    // fabric. Nothing is drawn over the garment and empty space stays empty.
    if(!/Coat|Sleeve|Lapel/.test(hit.object.name))return null;
    const radius=e.pointerType==='touch'?22:8,px=e.clientX-rect.left,py=e.clientY-rect.top,candidates=[];
    for(const [id,a] of Object.entries(character.focusPoints)){
      const world=a.node?a.node.getWorldPosition(new THREE.Vector3()):character.group.localToWorld(a.position.clone());
      const normal=a.normal.clone().transformDirection(character.group.matrixWorld);if(normal.dot(camera.position.clone().sub(world))<=0)continue;
      const screen=world.clone().project(camera);if(screen.z< -1||screen.z>1)continue;
      const distance=Math.hypot((screen.x*.5+.5)*rect.width-px,(-.5*screen.y+.5)*rect.height-py);
      if(distance<=radius)candidates.push({id,world,distance});
    }
    candidates.sort((a,b)=>a.distance-b.distance);
    for(const candidate of candidates){
      raycaster.set(camera.position,candidate.world.clone().sub(camera.position).normalize());
      const centerHit=firstVisibleHit(raycaster.intersectObject(character.group,true));
      if(centerHit&&contentId(centerHit.object)===candidate.id)return candidate.id;
    }
    return null;
  }
  function setHighlight(){character.badgeMeshes.forEach(m=>{const mats=Array.isArray(m.material)?m.material:[m.material];mats.forEach(mat=>{if(mat.emissive){mat.emissive.set(m.userData.contentId===hovered?0x6d7b83:m.userData.contentId===selected?0x55636c:0x000000);mat.emissiveIntensity=.11;}});});schedule();}
  function pointerDown(e){if(!canInteract()||e.button>0)return;pointer={id:e.pointerId,x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,dragged:false};canvas.setPointerCapture(e.pointerId);desired=state();options.onHover?.(null);}
  function pointerMove(e){
    if(!canInteract())return;if(pointer&&pointer.id===e.pointerId){const dx=e.clientX-pointer.lastX,dy=e.clientY-pointer.lastY;pointer.lastX=e.clientX;pointer.lastY=e.clientY;if(Math.hypot(e.clientX-pointer.x,e.clientY-pointer.y)>7)pointer.dragged=true;if(pointer.dragged){desired.yaw-=dx*.007;desired.pitch=THREE.MathUtils.clamp(desired.pitch+dy*.0028,-.12,.24);schedule();}return;}
    if(e.pointerType==='touch')return;const id=pick(e);canvas.style.cursor=id?'pointer':'grab';if(id!==hovered){hovered=id;setHighlight();}const rect=container.getBoundingClientRect();options.onHover?.(id,e.clientX-rect.left,e.clientY-rect.top);
  }
  function pointerUp(e){if(!pointer||pointer.id!==e.pointerId)return;const click=!pointer.dragged;pointer=null;if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);if(click&&canInteract()){const id=pick(e);if(id)options.onSelect?.(id);}}
  function cancelPointer(){if(pointer&&canvas.hasPointerCapture(pointer.id))canvas.releasePointerCapture(pointer.id);pointer=null;hovered=null;options.onHover?.(null);setHighlight();}
  function pointerLeave(){if(!pointer){hovered=null;setHighlight();options.onHover?.(null);}}
  function keyDown(e){if(!canInteract())return;if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();rotate(e.key==='ArrowLeft'?-.35:.35);}else if(e.key==='Home'){e.preventDefault();reset();}}
  function focus(id){
    const anchor=character.focusPoints[id];if(!anchor||disposed||contextLost)return Promise.resolve(false);if(intro)finishIntro();cancelPointer();cancelFocus();if(!snapshot)snapshot=state();character.group.updateMatrixWorld(true);
    const position=anchor.node?anchor.node.getWorldPosition(new THREE.Vector3()):character.group.localToWorld(anchor.position.clone()),normal=anchor.normal.clone().transformDirection(character.group.matrixWorld).normalize();
    const yaw=Math.atan2(normal.x,normal.z),pitch=Math.atan2(normal.y,Math.hypot(normal.x,normal.z));
    const align={yaw,pitch:THREE.MathUtils.clamp(pitch,-.2,.24),distance:Math.max(4.4,home.distance*.82),target:new THREE.Vector3(position.x*.25,THREE.MathUtils.clamp(position.y,1.2,2.4),position.z*.4)};
    const close={yaw,pitch:THREE.MathUtils.clamp(pitch,-.5,.5),distance:Math.max(.62,.38/camera.aspect),target:position.clone()};selected=id;setHighlight();
    return new Promise(resolve=>{focusMotion={start:state(),align,close,time:0,alignDuration:.65+Math.abs(angle(yaw-current.yaw))*.22,pushDuration:1.05,resolve};schedule();});
  }
  function restore(){cancelFocus();selected=null;setHighlight();if(snapshot){desired={...snapshot,target:snapshot.target.clone()};snapshot=null;}else desired={...home,target:home.target.clone()};schedule();}
  function reset(){if(intro)finishIntro();cancelFocus();snapshot=null;selected=null;desired={...home,target:home.target.clone()};setHighlight();schedule();}
  function rotate(amount){if(intro)return;cancelFocus();desired.yaw+=amount;schedule();}
  function skipIntro(){if(intro){finishIntro();return;}if(!introEverStarted){introSuppressed=true;if(!ready){ready=true;options.onReady?.();}finishIntro();}}
  function onLost(e){
    if(disposed)return;e.preventDefault();if(contextLost)return;
    // Error callbacks update the surrounding UI and may resize the scene.
    // Latch the failure before calling them so those updates cannot restart
    // this renderer; retry creates a fresh instance with its own context.
    contextLost=true;cancelAnimationFrame(frame);frame=0;last=0;intro=null;
    cancelPointer();cancelFocus();options.onError?.();
  }
  function onVisible(){last=0;if(document.hidden){cancelAnimationFrame(frame);frame=0;}else schedule();}
  canvas.addEventListener('pointerdown',pointerDown);canvas.addEventListener('pointermove',pointerMove);canvas.addEventListener('pointerup',pointerUp);canvas.addEventListener('pointercancel',cancelPointer);canvas.addEventListener('pointerleave',pointerLeave);canvas.addEventListener('keydown',keyDown);canvas.addEventListener('webglcontextlost',onLost);document.addEventListener('visibilitychange',onVisible);schedule();
  return {
    focus,restore,reset,rotate,resize,skipIntro,replayIntro:playIntro,
    setOcclusion(rect){occlusion=rect;resize();},setSelected(id){selected=id;setHighlight();},
    setLabels(){canvas.setAttribute('aria-label',container.getAttribute('aria-label')||'Interactive character');},
    setInteractive(value){interactive=value;if(!value)cancelPointer();},setReducedMotion(value){reduced=value;if(value&&intro)finishIntro();schedule();},
    getBadgePositions(){
      character.group.updateMatrixWorld(true);
      return Object.entries(character.focusPoints).map(([id,a])=>{
        const world=a.node?a.node.getWorldPosition(new THREE.Vector3()):character.group.localToWorld(a.position.clone());
        const normal=a.normal.clone().transformDirection(character.group.matrixWorld),facing=normal.dot(camera.position.clone().sub(world))>0;
        const p=world.clone().project(camera);
        return {id,x:(p.x*.5+.5)*container.clientWidth,y:(-.5*p.y+.5)*container.clientHeight,visible:facing&&Math.abs(p.x)<=1&&Math.abs(p.y)<=1&&p.z>=-1&&p.z<=1};
      });
    },
    dispose(){if(disposed)return;disposed=true;cancelFocus();cancelAnimationFrame(frame);observer.disconnect();document.removeEventListener('visibilitychange',onVisible);[['pointerdown',pointerDown],['pointermove',pointerMove],['pointerup',pointerUp],['pointercancel',cancelPointer],['pointerleave',pointerLeave],['keydown',keyDown],['webglcontextlost',onLost]].forEach(([name,fn])=>canvas.removeEventListener(name,fn));bodyReveal(1);revealMaterials.forEach(m=>m.dispose());character.dispose();portal.dispose();[shadowMap,contactMat,contactGeo,groundGeo,groundMat].forEach(x=>x.dispose());key.shadow.map?.dispose();renderer.dispose();renderer.forceContextLoss();container.replaceChildren();}
  };
}
