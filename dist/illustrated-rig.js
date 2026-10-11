// A small 2D cutout rig. It draws the original painted pixels, never a 3D mesh.
// Coordinates and joint masks are authored against the 1024 × 1536 master.
import { sampleEntrance } from './illustrated-physics.js';
const W = 1024, H = 1536, DEG = Math.PI / 180;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const rotate = (p, pivot, angle) => {
  const c = Math.cos(angle * DEG), s = Math.sin(angle * DEG), x = p[0] - pivot[0], y = p[1] - pivot[1];
  return [pivot[0] + x * c - y * s, pivot[1] + x * s + y * c];
};
const ARMS = [
  { shoulder: [326,392], elbow: [289,605], palm: [285,867], side: 'Left', polygon: [[327,363],[358,381],[355,478],[347,552],[337,635],[330,714],[328,786],[324,834],[314,852],[318,900],[311,932],[289,934],[264,918],[247,884],[248,850],[216,834],[213,792],[224,752],[235,687],[244,624],[245,593],[258,525],[281,438],[299,389]] },
  { shoulder: [673,392], elbow: [730,606], palm: [733,867], side: 'Right', polygon: [[664,362],[699,385],[716,430],[732,494],[746,559],[759,616],[773,672],[791,731],[806,772],[813,812],[804,835],[768,850],[773,882],[754,910],[728,930],[703,933],[686,918],[690,869],[695,842],[677,810],[670,747],[663,696],[647,610],[643,555],[648,473],[642,419]] },
];
const SCARVES = [
  { side: 'Left', pivot: [438,376], polygon: [[405,365],[466,365],[475,579],[488,793],[480,818],[469,865],[393,857],[408,797],[415,650]] },
  { side: 'Right', pivot: [535,376], polygon: [[502,365],[565,365],[567,571],[560,637],[572,696],[554,711],[485,707],[488,637],[491,570]] },
];
function path(ctx, polygon) { ctx.beginPath(); polygon.forEach(([x,y], i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y)); ctx.closePath(); }
function clippedImage(doc, image, polygon) {
  const layer = doc.createElement('canvas'); layer.width = W; layer.height = H;
  const c = layer.getContext('2d'); c.save(); path(c, polygon); c.clip(); c.drawImage(image, 0, 0, W, H); c.restore(); return layer;
}
// Draw horizontal quad strips. At the elbow/scarf root several strips blend
// the deformation continuously, avoiding a hard rotating rectangular seam.
function warp(ctx, texture, bounds, transform, step = 26) {
  const [x0,y0,x1,y1] = bounds;
  for (let y = y0; y < y1; y += step) {
    const bottom = Math.min(y1, y + step);
    const a=[x0,y], b=[x1,y], c=[x1,bottom], d=[x0,bottom];
    triangle(ctx, texture, [a,b,c], [transform(a),transform(b),transform(c)]);
    triangle(ctx, texture, [a,c,d], [transform(a),transform(c),transform(d)]);
  }
}
function triangle(ctx, image, src, dst) {
  const [a,b,c]=src, [A,B,C]=dst;
  const det=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]);
  if (!det) return;
  const u=((B[0]-A[0])*(c[1]-a[1])-(C[0]-A[0])*(b[1]-a[1]))/det;
  const v=((B[1]-A[1])*(c[1]-a[1])-(C[1]-A[1])*(b[1]-a[1]))/det;
  const w=((C[0]-A[0])*(b[0]-a[0])-(B[0]-A[0])*(c[0]-a[0]))/det;
  const z=((C[1]-A[1])*(b[0]-a[0])-(B[1]-A[1])*(c[0]-a[0]))/det;
  ctx.save();
  // Subpixel overlap prevents antialiased seams between adjacent triangles.
  const cx=(A[0]+B[0]+C[0])/3, cy=(A[1]+B[1]+C[1])/3;
  path(ctx, [A,B,C].map(p=>{const d=Math.hypot(p[0]-cx,p[1]-cy)||1;return [p[0]+(p[0]-cx)/d*.45,p[1]+(p[1]-cy)/d*.45];}));
  ctx.clip(); ctx.transform(u,v,w,z,A[0]-u*a[0]-w*a[1],A[1]-v*a[0]-z*a[1]); ctx.drawImage(image,0,0); ctx.restore();
}
function armTransform(arm, pose) {
  const shoulder = pose[`armLift${arm.side}`] || 0, elbow = pose[`elbow${arm.side}`] || 0;
  return p => {
    const bend=rotate(p,arm.elbow,elbow), weight=smooth((p[1]-554)/104);
    return rotate([p[0]+(bend[0]-p[0])*weight,p[1]+(bend[1]-p[1])*weight],arm.shoulder,shoulder);
  };
}
function knee(hip, ankle, a, b, direction) {
  const dx=ankle[0]-hip[0], dy=ankle[1]-hip[1], d=Math.min(a+b-.001,Math.max(.001,Math.hypot(dx,dy)));
  const along=(a*a-b*b+d*d)/(2*d), across=Math.sqrt(Math.max(0,a*a-along*along));
  return [hip[0]+dx/d*along-direction*dy/d*across, hip[1]+dy/d*along+direction*dx/d*across];
}
const LEGS = [
  { hip:[469,880], joint:[442,1190], ankle:[450,1452], direction:1, bounds:[270,800,575,1536] },
  { hip:[601,881], joint:[681,1196], ankle:[724,1451], direction:-1, bounds:[520,800,870,1536] },
];
function legTransform(leg, drop) {
  const lengthA=Math.hypot(leg.joint[0]-leg.hip[0],leg.joint[1]-leg.hip[1]), lengthB=Math.hypot(leg.ankle[0]-leg.joint[0],leg.ankle[1]-leg.joint[1]);
  const base=knee(leg.hip,leg.ankle,lengthA,lengthB,leg.direction);
  const bent=knee([leg.hip[0],leg.hip[1]+drop],leg.ankle,lengthA,lengthB,leg.direction);
  const dx=bent[0]-base[0], dy=bent[1]-base[1];
  return p=>{
    if(p[1]<=leg.hip[1])return [p[0],p[1]+drop];
    if(p[1]>=leg.ankle[1])return p;
    if(p[1]<=leg.joint[1]) { const t=smooth((p[1]-leg.hip[1])/(leg.joint[1]-leg.hip[1]));return [p[0]+dx*t,p[1]+drop*(1-t)+dy*t]; }
    const t=1-smooth((p[1]-leg.joint[1])/(leg.ankle[1]-leg.joint[1]));return [p[0]+dx*t,p[1]+dy*t];
  };
}
function portalPath(ctx, left, right, open) {
  const middle=(left[0]+right[0])/2, top=220+100*(1-open), bottom=1500;
  ctx.beginPath(); ctx.moveTo(middle,top);
  ctx.bezierCurveTo(middle-45*open,top+100,left[0]-20,left[1]-175,left[0],left[1]);
  ctx.bezierCurveTo(left[0]-20,left[1]+220,middle-155*open,bottom-20,middle,bottom);
  ctx.bezierCurveTo(middle+155*open,bottom-20,right[0]+20,right[1]+220,right[0],right[1]);
  ctx.bezierCurveTo(right[0]+20,right[1]-175,middle+45*open,top+100,middle,top); ctx.closePath();
}
export function createIllustrationRig(canvas, original, clean) {
  const doc=canvas.ownerDocument, ctx=canvas.getContext('2d',{alpha:true});
  canvas.width=2048;canvas.height=2048;
  const arms=ARMS.map(a=>({...a,texture:clippedImage(doc,original,a.polygon)}));
  const scarves=SCARVES.map(a=>({...a,texture:clippedImage(doc,original,a.polygon)}));
  // Generated pixels only fill previously hidden cloth. All visible embroidery,
  // shoes, hair and face remain the original artwork, including at rest.
  const painted=doc.createElement('canvas');painted.width=W;painted.height=H;
  const pc=painted.getContext('2d');pc.drawImage(clean,0,0,W,H);pc.save();
  pc.beginPath();pc.rect(0,0,W,H);
  [...ARMS,...SCARVES].forEach(part=>{part.polygon.forEach(([x,y],i)=>i?pc.lineTo(x,y):pc.moveTo(x,y));pc.closePath();});
  pc.clip('evenodd');pc.drawImage(original,0,0,W,H);pc.restore();
  const head=clippedImage(doc,original,[[0,0],[1024,0],[1024,248],[591,248],[565,269],[554,300],[542,324],[475,332],[448,302],[438,265],[390,250],[0,250]]);
  const torso=clippedImage(doc,painted,[[315,305],[705,305],[710,859],[530,893],[460,887],[289,859]]);
  const neckWraps=[clippedImage(doc,original,[[417,241],[444,266],[450,305],[473,333],[470,391],[404,391]]),clippedImage(doc,original,[[557,266],[577,240],[578,391],[491,391],[502,333],[543,296]])];
  const hems=[clippedImage(doc,painted,[[307,816],[484,816],[482,1210],[222,1210]]),clippedImage(doc,painted,[[499,816],[719,816],[841,1210],[525,1210]])];
  const legs=[clippedImage(doc,original,[[467,805],[530,805],[559,1190],[581,1440],[590,1536],[271,1536],[352,1360],[371,1177],[437,1180],[447,1069]]),clippedImage(doc,original,[[526,805],[535,805],[538,1037],[561,1191],[752,1171],[790,1400],[878,1536],[590,1536],[575,1430],[526,1140]])];
  let lastPose;
  const release=sampleEntrance(2.2);
  const releaseGrips=ARMS.map(a=>armTransform(a,release)(a.palm));
  function render(pose, { entrance=false, depth=1 }={}) {
    lastPose=pose;
    ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,2048,2048);ctx.translate(512,256);
    if(pose.phase==='idle'){
      ctx.drawImage(original,0,0,W,H);
      canvas.dataset.pose='idle';canvas.dataset.grounded='true';canvas.dataset.height='0.00000';return;
    }
    const drop=(pose.crouch||0)*54, lift=(pose.rootY||0)*H;
    const armMaps=arms.map(a=>armTransform(a,pose));
    const palms=arms.map((a,i)=>armMaps[i](a.palm));
    // The portal is fixed in the entrance plane. Before release, its grip points
    // are exactly the same transformed points as the painted palms.
    const opening=pose.portalOpen||0;
    const held=entrance && ['pull','anticipation'].includes(pose.phase);
    const beforeGrip=['slit','reach'].includes(pose.phase);
    const left=held?[palms[0][0],palms[0][1]+drop]:beforeGrip?[512-9-opening*32,850]:[512+(releaseGrips[0][0]-512)*opening,releaseGrips[0][1]];
    const right=held?[palms[1][0],palms[1][1]+drop]:beforeGrip?[512+9+opening*32,850]:[512+(releaseGrips[1][0]-512)*opening,releaseGrips[1][1]];
    if (entrance && pose.portalOpacity>0) {
      ctx.save();ctx.translate(512,1528);ctx.scale(.68,.68);ctx.translate(-512,-1528);
      ctx.globalAlpha=pose.portalOpacity;
      const glow=ctx.createRadialGradient(512,900,60,512,900,830);glow.addColorStop(0,'#09090e');glow.addColorStop(.65,'#11111a');glow.addColorStop(1,'#454050');
      portalPath(ctx,left,right,opening);ctx.fillStyle=glow;ctx.shadowColor='rgba(100,84,127,.35)';ctx.shadowBlur=27;ctx.fill();ctx.shadowBlur=0;
      ctx.lineWidth=3;ctx.strokeStyle='rgba(157,147,178,.72)';ctx.stroke();
      ctx.restore();
    }
    ctx.save();ctx.translate(512,1528-lift);ctx.scale(depth,depth);ctx.translate(-512,-1528);
    if (entrance && pose.reveal<1) {
      ctx.save();ctx.globalAlpha=smooth(((pose.reveal||0)-.15)/.6);portalPath(ctx,left,right,opening);ctx.clip();drawBody();ctx.restore();
    } else drawBody();
    ctx.globalAlpha = entrance ? smooth((pose.reveal||0)*5) : 1;
    // Sleeves overlap the body at the shoulder, then the unchanged neck scarf
    // covers the small inner shoulder seam. No two arm poses are cross-faded.
    arms.forEach((arm,i)=>{ctx.save();ctx.translate(0,drop);if(beforeGrip){portalPath(ctx,left,right,opening);ctx.clip();warp(ctx,arm.texture,[190,350,835,818],armMaps[i],8);ctx.restore();ctx.save();ctx.translate(0,drop);warp(ctx,arm.texture,[190,830,835,945],armMaps[i],8);}else{warp(ctx,arm.texture,[190,350,835,945],armMaps[i],8);}ctx.restore();});
    ctx.globalAlpha=1;
    if(!entrance || pose.reveal>.76) drawUpperDetails();
    ctx.restore();
    canvas.dataset.pose=pose.phase||'action';
    canvas.dataset.grounded=String(pose.grounded!==false);
    canvas.dataset.height=(pose.rootY||0).toFixed(5);
    function drawBody(){
      legs.forEach((leg,i)=>warp(ctx,leg,LEGS[i].bounds,legTransform(LEGS[i],drop),30));
      ctx.save();ctx.translate(0,drop);
      // Flexible coat tails hinge gradually below the waist; the upper seam
      // stays attached rather than rotating a whole rectangular coat half.
      hems.forEach((hem,i)=>warp(ctx,hem,i?[493,804,850,1210]:[220,804,493,1210],p=>rotate(p,[i?568:414,832],(pose[i?'coatRight':'coatLeft']||0)*smooth((p[1]-840)/330)),26));
      ctx.drawImage(torso,0,0);
      drawUpperDetails(false);
      ctx.restore();
    }
    function drawUpperDetails(withDrop=true){
      ctx.save();if(withDrop)ctx.translate(0,drop);
      scarves.forEach(s=>warp(ctx,s.texture,[385,354,590,872],p=>rotate(p,s.pivot,(pose[`scarf${s.side}`]||0)*smooth((p[1]-375)/250)),24));
      neckWraps.forEach(wrap=>ctx.drawImage(wrap,0,0));
      ctx.translate(499,304);ctx.rotate((pose.headTilt||0)*DEG);ctx.translate(-499,-304);ctx.drawImage(head,0,0);ctx.restore();
    }
  }
  return {render, clear(){ctx.clearRect(0,0,canvas.width,canvas.height);}, get pose(){return lastPose;} };
}
