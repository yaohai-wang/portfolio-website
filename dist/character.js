import * as THREE from './vendor/three.module.js';

/**
 * Continuous-surface character study, v3.
 * Editable 3D construction, not a final production sculpt or likeness-approved GLB.
 * Feet at zero, +Z faces forward. Anatomical left is +X.
 */
export function createCharacter() {
  const group = new THREE.Group();
  group.name = 'CharacterRoot';
  group.userData.assetStage = 'continuous-surface-coat-study';
  const badgeMeshes = [], focusPoints = {}, rig = {};
  const geometries = new Set(), materials = new Set(), textures = new Set(), skeletons = new Set();
  const v3 = (x=0,y=0,z=0) => new THREE.Vector3(x,y,z);
  const clamp = THREE.MathUtils.clamp;
  const smooth = t => {t=clamp(t,0,1);return t*t*(3-2*t);};
  function mat(color, roughness=.85, extra={}) {
    const m=new THREE.MeshStandardMaterial({color,roughness,...extra});
    materials.add(m);return m;
  }
  function add(geometry,material,parent=group,name='') {
    geometries.add(geometry);
    const m=new THREE.Mesh(geometry,material);m.castShadow=true;m.receiveShadow=true;
    if(name)m.name=name;parent.add(m);return m;
  }
  function pivot(name,position,parent=group) {
    const p=new THREE.Group();p.name=name;p.position.copy(position);parent.add(p);return p;
  }
  function joint(name,position,parent=group) {
    const bone=new THREE.Bone();bone.name=name;bone.position.copy(position);parent.add(bone);return bone;
  }
  function skinnedAdd(geometry,material,skeleton,origin,weights,name) {
    const index=[],weight=[],p=geometry.attributes.position;
    for(let i=0;i<p.count;i++){
      const w=weights(p.getY(i));
      index.push(0,1,skeleton.bones.length>2?2:0,0);weight.push(w[0]||0,w[1]||0,w[2]||0,0);
    }
    geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(index,4));
    geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weight,4));
    geometries.add(geometry);
    const mesh=new THREE.SkinnedMesh(geometry,material);mesh.name=name;
    mesh.position.copy(origin);mesh.castShadow=true;mesh.receiveShadow=true;
    // The bounds change throughout the cinematic pose, so do not cull with a
    // stale rest-pose box. The scene already controls full-character visibility.
    mesh.frustumCulled=false;group.add(mesh);group.updateMatrixWorld(true);mesh.bind(skeleton);
    return mesh;
  }
  function grid(nu,nv,fn,flip=false) {
    const positions=[],uv=[],index=[];
    for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){
      const p=fn(i/nu,j/nv);positions.push(p.x,p.y,p.z);uv.push(i/nu,j/nv);
    }
    for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){
      const a=j*(nu+1)+i,b=a+nu+1;
      if(flip)index.push(a,b,a+1,a+1,b,b+1);
      else index.push(a,a+1,b,a+1,b+1,b);
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(index);g.computeVertexNormals();
    // Closed rings duplicate their UV seam. Share the normal across that seam
    // so it does not draw a hard vertical stripe through the face or fabric.
    const p=g.attributes.position,n=g.attributes.normal;
    for(let j=0;j<=nv;j++){
      const a=j*(nu+1),b=a+nu;
      if(v3().fromBufferAttribute(p,a).distanceToSquared(v3().fromBufferAttribute(p,b))<1e-10){
        const normal=v3().fromBufferAttribute(n,a).add(v3().fromBufferAttribute(n,b)).normalize();
        n.setXYZ(a,normal.x,normal.y,normal.z);n.setXYZ(b,normal.x,normal.y,normal.z);
      }
    }
    return g;
  }
  function tube(points,r,material,parent=group,steps=18,sides=6) {
    const c=new THREE.CatmullRomCurve3(points.map(p=>Array.isArray(p)?v3(...p):p));
    return add(new THREE.TubeGeometry(c,steps,r,sides,false),material,parent);
  }
  function roundBox(w,h,d,r,material,position,parent=group) {
    const g=new THREE.BoxGeometry(w,h,d,10,6,10),p=g.attributes.position;
    const inside=v3(w/2-r,h/2-r,d/2-r);
    for(let i=0;i<p.count;i++){
      const q=v3(p.getX(i),p.getY(i),p.getZ(i));
      const c=v3(clamp(q.x,-inside.x,inside.x),clamp(q.y,-inside.y,inside.y),clamp(q.z,-inside.z,inside.z));
      q.sub(c).normalize().multiplyScalar(r).add(c);p.setXYZ(i,q.x,q.y,q.z);
    }
    g.computeVertexNormals();const m=add(g,material,parent);m.position.copy(position);return m;
  }
  const profileSlopes = new WeakMap();
  function sampleProfile(profile,y) {
    if(y<=profile[0][0])return profile[0].slice(1);
    if(y>=profile.at(-1)[0])return profile.at(-1).slice(1);
    let i=0;while(profile[i+1][0]<y)i++;
    // Catmull-Hermite derivatives continue across rings; smoothstep here would
    // force a horizontal tangent at every ring and create visible facial tiers.
    let slopes=profileSlopes.get(profile);
    if(!slopes){
      slopes=profile.map((row,j)=>row.slice(1).map((_,k)=>{
        const prev=profile[Math.max(0,j-1)],next=profile[Math.min(profile.length-1,j+1)];
        return (next[k+1]-prev[k+1])/(next[0]-prev[0]);
      }));profileSlopes.set(profile,slopes);
    }
    const a=profile[i],b=profile[i+1],h=b[0]-a[0],t=(y-a[0])/h,t2=t*t,t3=t2*t;
    return a.slice(1).map((val,k)=>Math.max(.001,
      (2*t3-3*t2+1)*val+(t3-2*t2+t)*h*slopes[i][k]
      +(-2*t3+3*t2)*b[k+1]+(t3-t2)*h*slopes[i+1][k]));
  }
  function softShape(points,material,surface,parent=group,depth=.013) {
    const shape=new THREE.Shape();shape.moveTo(...points[0]);points.slice(1).forEach(p=>shape.lineTo(...p));shape.closePath();
    const g=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:.006,bevelThickness:.004});
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i);p.setZ(i,p.getZ(i)+surface(x,y));}
    g.computeVertexNormals();return add(g,material,parent);
  }
  function texture(canvas) {
    const t=new THREE.CanvasTexture(canvas);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;
    textures.add(t);return t;
  }
  const skin=mat('#deb29b',.74);
  const lidMat=mat('#d8a18d',.83);
  const lipMat=mat('#b9847c',.8);
  const lowerLip=mat('#d5a292',.77);
  const mouthMat=mat('#996b64',.95);
  const hairMat=mat('#171719',.9);
  const hairSoft=mat('#252124',.93);
  const hairDetail=mat('#332b2d',.95);
  const black=mat('#202026',.88);
  const frameMat=mat('#1c1c23',.36);
  const soleMat=mat('#272930',.92);
  const leatherMat=mat('#373137',.79);
  const wineMat=mat('#70424a',.83);
  const shoeStitch=mat('#9b827b',.94);
  const irisMat=mat('#3b2722',.55);
  const eyeMat=mat('#f5e9df',.53);
  const eyeGlint=mat('#fff8ef',.22);
  const lensMat=mat('#d9e9ee',.1,{transparent:true,opacity:.035,depthWrite:false});

  // Fine wool / denim weave is sampled under light, rather than printed symbols.
  function weaveTexture(kind) {
    const canvas=document.createElement('canvas');canvas.width=canvas.height=1024;
    const c=canvas.getContext('2d');c.fillStyle=kind==='wool'?'#5e5b63':'#637b93';c.fillRect(0,0,1024,1024);
    let seed=714312;const rand=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};
    for(let i=0;i<80000;i++){
      const x=rand()*1024,y=rand()*1024,l=kind==='wool'?1+rand()*3:3+rand()*7;
      const a=kind==='wool'? .07+rand()*.065:.08+rand()*.12;
      c.strokeStyle=rand()>.48?'rgba(255,248,237,'+a+')':'rgba(0,0,10,'+a+')';
      c.lineWidth=kind==='wool'?.6:.7;c.beginPath();c.moveTo(x,y);c.lineTo(x+l*.45,y-l);c.stroke();
    }
    if(kind==='denim'){
      c.globalAlpha=.045;c.strokeStyle='#e9e2ce';c.lineWidth=1;
      for(let y=-1024;y<1024;y+=5){c.beginPath();c.moveTo(0,y);c.lineTo(1024,y+1024);c.stroke();}
    }
    const t=texture(canvas);t.wrapS=t.wrapT=THREE.RepeatWrapping;return t;
  }
  const woolTexture=weaveTexture('wool'),denimTexture=weaveTexture('denim');
  const coatMat=mat('#a29ea6',.92,{map:woolTexture,bumpMap:woolTexture,bumpScale:.0024,side:THREE.DoubleSide});
  const lapelMat=mat('#bab3bd',.94,{map:woolTexture,bumpMap:woolTexture,bumpScale:.002,side:THREE.DoubleSide});
  const coatSeam=mat('#625c65',.98);
  const denimMat=mat('#e3e7ed',.98,{map:denimTexture,bumpMap:denimTexture,bumpScale:.0015});
  const denimThread=mat('#a4a499',1);
  const knitMat=mat('#26262a',1);
  const buttonMat=mat('#3b3438',.55,{metalness:.1});

  // Articulation groups: geometry is authored around local joint origins.
  rig.leftArm=joint('LeftArm',v3(.415,2.35,0));
  rig.rightArm=joint('RightArm',v3(-.415,2.35,0));
  rig.leftForearm=joint('LeftForearm',v3(0,-.42,0),rig.leftArm);
  rig.rightForearm=joint('RightForearm',v3(0,-.42,0),rig.rightArm);
  rig.leftLeg=joint('LeftLeg',v3(.18,1.47,0));
  rig.rightLeg=joint('RightLeg',v3(-.18,1.47,0));
  rig.leftKnee=joint('LeftKnee',v3(0,-.73,0),rig.leftLeg);
  rig.rightKnee=joint('RightKnee',v3(0,-.73,0),rig.rightLeg);
  rig.leftFoot=joint('LeftFoot',v3(0,-.58,0),rig.leftKnee);
  rig.rightFoot=joint('RightFoot',v3(0,-.58,0),rig.rightKnee);
  rig.head=pivot('HeadRig',v3(0,2.54,0));
  rig.head.rotation.z=-.035;rig.head.rotation.y=.025;
  const leftPanel=pivot('LeftCoatPanel',v3(0,1.47,0));
  const rightPanel=pivot('RightCoatPanel',v3(0,1.47,0));
  rig.coatPanels=[leftPanel,rightPanel];

  const legProfile=[[.145,.162,.167],[.23,.192,.176],[.42,.177,.171],[.68,.17,.176],[.95,.183,.182],[1.24,.174,.183],[1.49,.173,.178]];
  for(const side of [-1,1]){
    const leg=side>0?rig.leftLeg:rig.rightLeg,knee=side>0?rig.leftKnee:rig.rightKnee,foot=side>0?rig.leftFoot:rig.rightFoot;
    group.updateMatrixWorld(true);
    const skeleton=new THREE.Skeleton([leg,knee,foot]);skeletons.add(skeleton);
    const weights=yLocal=>{
      const y=yLocal+1.47,thigh=smooth((y-.60)/.28),ankle=1-smooth((y-.155)/.105);
      return [thigh,(1-thigh)*(1-ankle),(1-thigh)*ankle];
    };
    const g=grid(44,58,(u,v)=>{
      const y=.145+v*1.345,[rx,rz]=sampleProfile(legProfile,y),a=u*Math.PI*2;
      const fold=.010*Math.sin(a*3+y*15)*(1-smooth((y-.18)/.46));
      const shift=side*.019*(1-v);
      return v3(Math.sin(a)*(rx+fold)+shift,y-1.47,Math.cos(a)*(rz+fold));
    });
    skinnedAdd(g,denimMat,skeleton,leg.position,weights,'DenimLeg');
    // Long seams share the same weights as the cloth; they stay on the pants
    // when the knee bends and the ankle compensates at landing.
    for(const sign of [-1,1]){
      const pts=[];for(let j=0;j<=24;j++){const y=.17+j/24*1.16,[rx,rz]=sampleProfile(legProfile,y);pts.push(v3(sign*rx*.72+side*.012,y-1.47,rz*.71+.003));}
      const seam=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),40,.0027,4,false);
      skinnedAdd(seam,denimThread,skeleton,leg.position,weights,'DenimSeam');
    }
    const cuffPts=[];for(let i=0;i<=40;i++){const a=i/40*Math.PI*2;cuffPts.push(v3(Math.sin(a)*.165+side*.018,.169-1.47+Math.sin(a*3)*.01,Math.cos(a)*.17));}
    const cuff=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cuffPts),42,.005,5,false);
    skinnedAdd(cuff,denimThread,skeleton,leg.position,weights,'DenimCuff');
    const sx=side*.018,ankleY=.16;
    roundBox(.302,.083,.465,.034,soleMat,v3(sx,.0415-ankleY,.065),foot);
    roundBox(.282,.126,.418,.047,leatherMat,v3(sx,.134-ankleY,.06),foot);
    roundBox(.244,.052,.177,.027,wineMat,v3(sx,.166-ankleY,.144),foot);
    roundBox(.179,.029,.142,.015,wineMat,v3(sx,.194-ankleY,.02),foot);
    tube([[sx-.136,.081-ankleY,-.09],[sx-.14,.083-ankleY,.15],[sx-.075,.08-ankleY,.28],[sx+.09,.08-ankleY,.27],[sx+.141,.08-ankleY,.14]],.0035,shoeStitch,foot,25,4);
    for(let i=0;i<4;i++)tube([[sx-.074,.209-ankleY,.004+i*.026],[sx,.217-ankleY,.017+i*.026],[sx+.074,.207-ankleY,.005+i*.026]],.0055,wineMat,foot,8,5);
  }

  // The black knit layer remains visible through the opening of the coat.
  const bodyProfile=[[1.42,.322,.195],[1.78,.326,.208],[2.12,.359,.217],[2.34,.349,.202],[2.48,.16,.125],[2.54,.108,.103]];
  add(grid(48,28,(u,v)=>{const y=1.42+v*1.12,[rx,rz]=sampleProfile(bodyProfile,y),a=u*Math.PI*2;return v3(Math.sin(a)*rx,y,Math.cos(a)*rz);}),knitMat,group,'KnitTorso');
  for(let i=0;i<18;i++){
    const x=-.105+i*.012;
    tube([[x,2.46,.111],[x,2.495,.113],[x,2.51,.102]],.0017,coatSeam,group,6,3);
  }
  const coatProfile=[[1.45,.38,.235],[1.65,.389,.244],[1.92,.41,.25],[2.2,.413,.237],[2.34,.398,.221],[2.44,.327,.184],[2.49,.245,.144]];
  function coatAt(phi,y,lower=false){
    let rx,rz;
    if(lower){const t=clamp((y-.69)/.78,0,1);rx=THREE.MathUtils.lerp(.494,.38,smooth(t));rz=THREE.MathUtils.lerp(.283,.235,smooth(t));}
    else [rx,rz]=sampleProfile(coatProfile,y);
    const fold=(lower?.014:.005)*Math.sin(phi*7+y*8)*(.65+.35*Math.cos(phi*2));
    const sway=lower?.01*Math.sin(y*7+phi*2):0;
    return v3(Math.sin(phi)*(rx+fold),y,Math.cos(phi)*(rz+fold)+sway);
  }
  add(grid(76,38,(u,v)=>{
    const y=1.45+v*1.04,gap=THREE.MathUtils.lerp(.135,.50,smooth((y-2.03)/.48));
    return coatAt(gap+u*(Math.PI*2-gap*2),y);
  }),coatMat,group,'CoatTorso');
  // Each skirt half has a waist hinge for modest cloth follow-through.
  for(const side of [-1,1]){
    const p=side>0?leftPanel:rightPanel;
    const start=side>0?.115:Math.PI,end=side>0?Math.PI:Math.PI*2-.115;
    add(grid(46,35,(u,v)=>{
      const y=.69+v*.79,point=coatAt(start+u*(end-start),y,true);
      point.y-=1.47;return point;
    }),coatMat,p,'CoatSkirt');
    const edge=[];
    for(let j=0;j<=26;j++){const y=.7+j/26*.775,point=coatAt(side>0?.116:Math.PI*2-.116,y,true);point.y-=1.47;point.z+=.004;edge.push(point);}
    tube(edge,.0042,coatSeam,p,32,5);
    const hem=[];
    for(let j=0;j<=38;j++){const q=coatAt(start+(end-start)*j/38,.704,true);q.y-=1.47;hem.push(q);}
    tube(hem,.0045,coatSeam,p,40,5);
  }
  function coatFront(x,y,lower=y<1.48) {
    const profile=lower?[THREE.MathUtils.lerp(.494,.38,smooth((y-.69)/.78)),THREE.MathUtils.lerp(.283,.235,smooth((y-.69)/.78))]:sampleProfile(coatProfile,y);
    const phi=Math.asin(clamp(x/profile[0],-.995,.995));
    return coatAt(phi,y,lower).z;
  }
  function coatBack(x,y) {const [rx]=sampleProfile(coatProfile,y);return coatAt(Math.PI-Math.asin(clamp(x/rx,-.98,.98)),y).z;}
  for(const side of [-1,1]){
    const points=[[.104,2.474],[.239,2.447],[.35,2.314],[.259,2.311],[.31,2.243],[.115,1.991],[.154,2.269]].map(p=>[p[0]*side,p[1]]);
    softShape(points,lapelMat,(x,y)=>coatFront(x,y)+.014);
    tube([[side*.103,2.467,coatFront(side*.103,2.467)+.039],[side*.243,2.438,coatFront(side*.243,2.438)+.039],[side*.337,2.316,coatFront(side*.337,2.316)+.039]],.0022,coatSeam,group,18,4);
    // Slanted welt pocket with its stitched opening.
    const pocketX=side*.292;
    const pocket=[[pocketX-side*.065,1.62],[pocketX+side*.063,1.687],[pocketX+side*.071,1.66],[pocketX-side*.055,1.593]];
    softShape(pocket,lapelMat,(x,y)=>coatFront(x,y)+.012,group,.004);
    tube(pocket.slice(0,2).map(([x,y])=>[x,y,coatFront(x,y)+.025]),.0025,coatSeam,group,8,4);
    // The arms use continuous ring surfaces, including an anatomical elbow pivot.
    const arm=side>0?rig.leftArm:rig.rightArm,forearm=side>0?rig.leftForearm:rig.rightForearm;
    // One unbroken sleeve spans the shoulder and elbow. A broad weight
    // transition deforms the cloth continuously, without a transverse cap seam.
    const sleeveProfile=[[-.845,.101,.106],[-.803,.119,.117],[-.57,.13,.134],[-.42,.136,.142],
      [-.28,.151,.154],[-.1,.158,.155],[.011,.125,.129],[.056,.077,.081],[.082,.003,.004]];
    group.updateMatrixWorld(true);
    const sleeveSkeleton=new THREE.Skeleton([arm,forearm]);skeletons.add(sleeveSkeleton);
    const sleeve=grid(48,64,(u,v)=>{
      const y=-.845+v*.927,[rx,rz]=sampleProfile(sleeveProfile,y),a=u*Math.PI*2;
      const fold=.0025*Math.sin(a*5+y*13)*(1-smooth((y+.84)/.92));
      return v3(Math.sin(a)*(rx+fold),y,Math.cos(a)*(rz+fold));
    });
    skinnedAdd(sleeve,coatMat,sleeveSkeleton,arm.position,y=>{
      const upper=smooth((y+.55)/.25);return [upper,1-upper,0];
    },'ContinuousSleeve');
    // Bound cuff, small sleeve button and seam.
    add(grid(36,5,(u,v)=>{const a=u*Math.PI*2;return v3(Math.sin(a)*.103,-.455+v*.04,Math.cos(a)*.109);}),knitMat,forearm);
    const cuff=[];for(let i=0;i<=40;i++){const a=i/40*Math.PI*2;cuff.push([Math.sin(a)*.112,-.398,Math.cos(a)*.119]);}
    tube(cuff,.0033,coatSeam,forearm,40,4);
    const cuffButton=add(new THREE.CylinderGeometry(.022,.022,.011,24),buttonMat,forearm);
    cuffButton.rotation.z=Math.PI/2;cuffButton.position.set(side*.12,-.352,.012);
    // A shaped palm with closed cross-sections, followed by curved fingers.
    const palmProfile=[[-.556,.048,.029],[-.533,.062,.039],[-.47,.068,.044],[-.423,.05,.039]];
    add(grid(32,22,(u,v)=>{
      const y=-.558+v*.136,[rx,rz]=sampleProfile(palmProfile,y),a=u*Math.PI*2;
      return v3(Math.sin(a)*rx,y,.021+Math.cos(a)*rz);
    }),skin,forearm,'Palm');
    for(let f=0;f<4;f++){
      const x=(f-1.5)*.029, len=.104-Math.abs(f-1.5)*.015;
      const points=[[x,-.53,.031],[x*1.025,-.575,.036],[x*.99,-.55-len,.019],[x*.92,-.565-len,.005]];
      const path=new THREE.CatmullRomCurve3(points.map(p=>v3(...p)));
      const frames=path.computeFrenetFrames(15,false);
      const geo=grid(9,15,(u,t)=>{
        const p=path.getPointAt(t),a=u*Math.PI*2,r=.016*Math.pow(Math.sin(Math.PI*(.09+t*.91)),.45);
        return p.addScaledVector(frames.normals[Math.round(t*15)],Math.cos(a)*r).addScaledVector(frames.binormals[Math.round(t*15)],Math.sin(a)*r*.84);
      });
      add(geo,skin,forearm,'Finger');
    }
    const thumbPath=new THREE.CatmullRomCurve3([v3(-side*.055,-.49,.051),v3(-side*.083,-.524,.061),v3(-side*.079,-.559,.074),v3(-side*.065,-.575,.073)]);
    const tf=thumbPath.computeFrenetFrames(15,false);
    add(grid(10,15,(u,t)=>{const p=thumbPath.getPointAt(t),a=u*Math.PI*2,r=.022*Math.pow(Math.sin(Math.PI*(.11+t*.89)),.5);return p.addScaledVector(tf.normals[Math.round(t*15)],Math.cos(a)*r).addScaledVector(tf.binormals[Math.round(t*15)],Math.sin(a)*r*.85);}),skin,forearm,'Thumb');
  }
  // Real button recesses and tiny stitches on the coat opening.
  for(const y of [1.865,1.57,1.28]){
    const x=-.076,z=coatFront(x,y)+.022,parent=y<1.48?rightPanel:group;
    const localY=y-(parent===rightPanel?1.47:0);
    const b=add(new THREE.CylinderGeometry(.019,.019,.009,24),buttonMat,parent);b.rotation.x=Math.PI/2;b.position.set(x,localY,z);
    const rim=add(new THREE.TorusGeometry(.012,.0022,5,24),coatSeam,parent);rim.position.set(x,localY,z+.006);
  }

  // Tartan is constructed locally and then lit as a woven fabric surface.
  function scarfTexture() {
    const canvas=document.createElement('canvas');canvas.width=canvas.height=512;const c=canvas.getContext('2d');
    c.fillStyle='#c8b298';c.fillRect(0,0,512,512);
    const bands=[[29,26,'#2a292a'],[62,17,'#ece1cf'],[86,25,'#2d2b2c'],[121,10,'#302c2c'],[256,11,'#a8433d'],[375,9,'#a45142']];
    for(const [p,w,color] of bands){c.globalAlpha=.85;c.fillStyle=color;c.fillRect(p,0,w,512);c.globalAlpha=.8;c.fillRect(0,p,512,w);}
    c.globalAlpha=.13;c.lineWidth=1;
    for(let x=0;x<512;x+=2){c.strokeStyle=x%4?'#fff4df':'#40372e';c.beginPath();c.moveTo(x,0);c.lineTo(x,512);c.stroke();}
    for(let y=0;y<512;y+=3){c.strokeStyle=y%6?'#f4e3c8':'#4b423b';c.beginPath();c.moveTo(0,y);c.lineTo(512,y);c.stroke();}
    const t=texture(canvas);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(1,2.6);return t;
  }
  const plaid=scarfTexture();
  const scarfMat=mat('#fff5df',.98,{map:plaid,bumpMap:plaid,bumpScale:.0018,side:THREE.DoubleSide});
  const fringeMat=mat('#bda58b',1),fringeDark=mat('#63594e',1);
  // Shaped neck, mostly sheltered by the scarf and knit neckline.
  add(grid(40,20,(u,v)=>{const y=2.48+v*.30,a=u*Math.PI*2,r=.106-.012*Math.sin(v*Math.PI);return v3(Math.sin(a)*r,y,Math.cos(a)*r-.013);}),skin,group,'Neck');
  const neckScarf=add(new THREE.TorusGeometry(.129,.039,12,48),scarfMat);
  neckScarf.rotation.x=Math.PI/2;neckScarf.position.set(0,2.612,-.014);neckScarf.scale.z=1.11;
  for(const side of [-1,1]){
    const end=side<0?1.615:1.865;
    const path=new THREE.CatmullRomCurve3([v3(side*.106,2.657,.021),v3(side*.139,2.48,.218),v3(side*.145,2.23,.283),v3(side*.119,1.99,.299),v3(side*.14,end,.304)]);
    const g=grid(14,56,(u,t)=>{
      const p=path.getPointAt(t);
      p.x+=(u-.5)*.127;p.z+=Math.sin(u*Math.PI)*.009+Math.sin(t*9+u*3)*.005;return p;
    },true);
    add(g,scarfMat,group,'ScarfTail');
    for(let i=0;i<15;i++){
      const x=side*.14+(i/14-.5)*.122,z=.307+Math.sin(i*.7)*.003;
      tube([[x,end,z],[x+Math.sin(i)*.006,end-.045,z+.008],[x+Math.sin(i*1.3)*.01,end-.075-Math.sin(i*.6)*.012,z+.002]],.0019,i%4===0?fringeDark:fringeMat,group,10,4);
    }
  }

  // Continuous custom face: nasal bridge, tip, orbital recesses, cheek volume
  // and chin are deformations of one smooth, high-resolution surface.
  const headProfile=[[2.725,.048,.061],[2.753,.11,.122],[2.801,.171,.151],[2.861,.225,.183],
    [2.94,.279,.221],[3.022,.291,.239],[3.116,.296,.247],[3.217,.278,.237],[3.294,.22,.191],[3.35,.116,.11],[3.369,.006,.006]];
  const gauss=(x,y,cx,cy,sx,sy)=>Math.exp(-.5*(Math.pow((x-cx)/sx,2)+Math.pow((y-cy)/sy,2)));
  function faceRelief(x,y) {
    return .032*gauss(x,y,0,3.09,.036,.078)+.060*gauss(x,y,0,3.038,.047,.034)
      +.008*gauss(x,y,0,3.005,.058,.026)
      -.014*(gauss(x,y,-.039,3.017,.017,.012)+gauss(x,y,.039,3.017,.017,.012))
      -.022*(gauss(x,y,-.135,3.135,.073,.037)+gauss(x,y,.135,3.135,.073,.037))
      +.021*(gauss(x,y,-.128,3.193,.08,.023)+gauss(x,y,.128,3.193,.08,.023))
      +.018*(gauss(x,y,-.18,3.028,.075,.041)+gauss(x,y,.18,3.028,.075,.041))
      +.010*gauss(x,y,0,2.937,.108,.055)+.012*gauss(x,y,0,2.836,.11,.064);
  }
  function faceZ(x,y) {
    const [rx,rz]=sampleProfile(headProfile,y);
    const front=Math.sqrt(Math.max(0,1-Math.pow(x/Math.max(rx,.005),2)));
    return front*rz+faceRelief(x,y)*Math.pow(front,4);
  }
  const headGeo=grid(104,83,(u,v)=>{
    const y=2.725+v*.644,[rx,rz]=sampleProfile(headProfile,y),a=u*Math.PI*2;
    const x=Math.sin(a)*rx,front=Math.max(0,Math.cos(a));
    return v3(x,y-2.58,Math.cos(a)*rz+faceRelief(x,y)*Math.pow(front,4));
  });
  const skinColors=[],baseSkin=new THREE.Color('#dfb49d'),blush=new THREE.Color('#d19a86');
  const hp=headGeo.attributes.position;
  for(let i=0;i<hp.count;i++){
    const x=hp.getX(i),y=hp.getY(i)+2.58,z=hp.getZ(i);
    const tint=(gauss(x,y,-.20,3.01,.06,.036)+gauss(x,y,.20,3.01,.06,.036))*.20*(z>0?1:0);
    const c=baseSkin.clone().lerp(blush,tint);skinColors.push(c.r,c.g,c.b);
  }
  headGeo.setAttribute('color',new THREE.Float32BufferAttribute(skinColors,3));
  add(headGeo,mat('#ffffff',.75,{vertexColors:true}),rig.head,'ContinuousHead');

  // Ears are a single contoured pinna surface each, with a shallow concha.
  for(const side of [-1,1]){
    const earGeo=grid(44,14,(u,r)=>{
      const a=u*Math.PI*2,x=side*(.286+r*.06*Math.cos(a)),y=3.053+r*.086*Math.sin(a);
      const rim=.018*Math.exp(-Math.pow((r-.76)/.14,2));
      const z=.004+r*.035+rim-.021*(1-r)*Math.max(0,Math.cos(a));
      return v3(x,y-2.58,z);
    },side>0);
    const ear=add(earGeo,skin,rig.head,'Ear');ear.material.side=THREE.DoubleSide;
    // Inner fold follows the pinna rather than sitting as a separate ball.
    const inner=[];
    for(let i=0;i<18;i++){const a=-1.1+i/17*3.7;inner.push([side*(.288+.03*Math.cos(a)),3.055+.052*Math.sin(a)-2.58,.025]);}
    tube(inner,.003,lidMat,rig.head,22,5);
  }
  function eyeOutline(side,a,scale=1) {
    const x=side*.131+Math.cos(a)*.077*scale;
    const h=Math.sin(a)>0?.034:.026;
    const y=3.137+Math.sin(a)*h*scale;
    return {x,y};
  }
  for(const side of [-1,1]){
    // Almond-shaped, shallow ocular surface with a continuous surrounding lid.
    const eyeGeo=grid(44,15,(u,r)=>{
      const a=u*Math.PI*2,{x,y}=eyeOutline(side,a,r);
      return v3(x,y-2.58,faceZ(x,y)+.0025+.013*(1-r*r));
    },true);
    add(eyeGeo,eyeMat,rig.head,'EyeWhite');
    const lidGeo=grid(48,5,(u,v)=>{
      const a=u*Math.PI*2,{x,y}=eyeOutline(side,a,1+v*.17);
      return v3(x,y-2.58,faceZ(x,y)+.004*Math.sin(v*Math.PI)+.003*(1-v));
    },true);
    add(lidGeo,skin,rig.head,'Eyelid');
    const lash=[];
    for(let i=0;i<=20;i++){const a=i/20*Math.PI,{x,y}=eyeOutline(side,a);lash.push([x,y-2.58,faceZ(x,y)+.004]);}
    tube(lash,.0018,mouthMat,rig.head,22,4);
    const ex=side*.131+.009,ey=3.137,ez=faceZ(side*.131,ey)+.017;
    add(grid(40,12,(u,r)=>{const a=u*Math.PI*2;return v3(ex+Math.cos(a)*.027*r,ey-2.58+Math.sin(a)*.031*r,ez+.005*(1-r*r));},true),irisMat,rig.head,'Iris');
    const pupil=add(new THREE.CircleGeometry(.013,32),frameMat,rig.head);pupil.position.set(ex,ey-2.58,ez+.006);
    const catchLight=add(new THREE.CircleGeometry(.0044,16),eyeGlint,rig.head);catchLight.position.set(ex-.008,ey+.011-2.58,ez+.008);
    const smallLight=add(new THREE.CircleGeometry(.0016,10),eyeGlint,rig.head);smallLight.position.set(ex+.009,ey-.008-2.58,ez+.008);
    // Flat tapered eyebrow ribbon, not a thick sausage-shaped tube.
    add(grid(24,5,(u,v)=>{
      const x=side*.131+(u-.5)*.181,y=3.211+.009*Math.sin(u*Math.PI)-(v-.5)*(.007+.009*Math.sin(u*Math.PI));
      return v3(x,y-2.58,faceZ(x,y)+.008);
    },true),hairSoft,rig.head,'Eyebrow');
  }
  const smileY=x=>2.932+.008*Math.pow(x/.10,2)+.012*x;
  function lipSurface(upper) {
    return grid(42,9,(u,v)=>{
      const x=(u-.5)*.209,t=x/.1045,line=smileY(x);
      const width=upper?(.006+.007*Math.exp(-Math.pow((Math.abs(t)-.25)/.22,2))):.020;
      const y=line+(upper?1:-1)*width*Math.pow(Math.max(0,1-t*t),.65)*v;
      return v3(x,y-2.58,faceZ(x,y)+.004+.009*Math.sin(v*Math.PI)*Math.max(0,1-t*t));
    },!upper);
  }
  add(lipSurface(true),lipMat,rig.head,'UpperLip');
  add(lipSurface(false),lowerLip,rig.head,'LowerLip');
  const mouth=[];
  for(let i=0;i<=32;i++){const x=-.106+i/32*.212,y=smileY(x);mouth.push([x,y-2.58,faceZ(x,y)+.0038]);}
  tube(mouth,.00105,mouthMat,rig.head,34,4);

  // Oversized but light acetate eyewear with real bridge and temple geometry.
  const eyewearZ=x=>.310-.115*Math.pow(Math.abs(x)/.28,1.55);
  function frameLoop(cx) {
    const pts=[],n=3;
    for(let i=0;i<=60;i++){const a=i/60*Math.PI*2,co=Math.cos(a),si=Math.sin(a);
      const x=cx+Math.sign(co)*Math.pow(Math.abs(co),2/n)*.12;
      pts.push([x,3.142-2.58+Math.sign(si)*Math.pow(Math.abs(si),2/n)*.089,eyewearZ(x)]);}
    return pts;
  }
  for(const side of [-1,1]){
    tube(frameLoop(side*.137),.0105,frameMat,rig.head,64,8);
    const lensGeo=grid(44,10,(u,r)=>{
      const a=u*Math.PI*2;
      const x=side*.137+Math.cos(a)*.111*r;
      return v3(x,3.142-2.58+Math.sin(a)*.08*r,eyewearZ(x)-.006);
    },true);
    add(lensGeo,lensMat,rig.head,'Lens');
    tube([[side*.255,3.169-2.58,eyewearZ(side*.255)],[side*.289,3.18-2.58,.152],[side*.313,3.16-2.58,.033],[side*.311,3.113-2.58,-.013]],.008,frameMat,rig.head,24,7);
  }
  tube([[-.019,3.154-2.58,.308],[0,3.165-2.58,.319],[.019,3.154-2.58,.308]],.009,frameMat,rig.head,12,7);

  // A close-fitting underlayer supports overlapping, side-swept locks.  Its
  // hairline stays behind those locks, so there is no visible helmet edge.
  const hairShell=grid(80,30,(u,v)=>{
    const a=u*Math.PI*2,front=(Math.cos(a)+1)/2;
    const edge=2.18-.87*Math.pow(front,2.8)+.05*Math.sin(a*5+.3)*Math.pow(front,3);
    const t=v*edge,wave=(.003*Math.sin(a*9+t*2)+.002*Math.sin(a*15-t*3))*Math.sin(t);
    return v3(Math.sin(a)*Math.sin(t)*(.316+wave),3.203-2.58+Math.cos(t)*(.247+wave),-.018+Math.cos(a)*Math.sin(t)*(.267+wave));
  },true);
  add(hairShell,hairMat,rig.head,'HairMass');
  function hairClump(points,width,depth,material) {
    const path=new THREE.CatmullRomCurve3(points.map(p=>v3(p[0],p[1]-2.58,p[2])));
    const g=grid(10,22,(u,t)=>{
      const p=path.getPointAt(t),tangent=path.getTangentAt(t);
      const outward=v3(p.x,(p.y-(3.18-2.58))*.8,p.z+.012).normalize();
      const across=new THREE.Vector3().crossVectors(tangent,outward).normalize();
      const normal=new THREE.Vector3().crossVectors(tangent,across).normalize();
      const a=u*Math.PI*2,taper=(.58+.42*Math.sin(t*Math.PI))*(1-.985*Math.pow(t,3.5));
      return p.addScaledVector(across,Math.cos(a)*width*taper).addScaledVector(normal,Math.sin(a)*depth*taper);
    });
    add(g,material,rig.head,'HairClump');
    return path;
  }
  const frontLocks=[
    [[-.245,3.37,.09],[-.283,3.382,.156],[-.308,3.28,.167],[-.302,3.151,.138]],
    [[-.21,3.419,.018],[-.245,3.433,.125],[-.266,3.306,.207],[-.257,3.181,.196]],
    [[-.162,3.46,-.012],[-.205,3.476,.128],[-.232,3.341,.246],[-.224,3.198,.241]],
    [[-.103,3.441,.033],[-.153,3.49,.145],[-.191,3.324,.277],[-.171,3.175,.28]],
    [[-.071,3.463,.034],[-.099,3.454,.16],[-.141,3.327,.283],[-.102,3.268,.291]],
    [[-.021,3.463,.015],[.048,3.48,.116],[.02,3.341,.274],[-.026,3.234,.298]],
    [[.052,3.467,-.008],[.128,3.47,.124],[.102,3.342,.261],[.053,3.275,.287]],
    [[.10,3.425,.041],[.196,3.453,.121],[.189,3.321,.237],[.138,3.187,.266]],
    [[.156,3.433,.013],[.243,3.433,.104],[.249,3.302,.197],[.204,3.164,.22]],
    [[.219,3.365,.023],[.29,3.389,.106],[.302,3.27,.161],[.278,3.129,.167]],
    [[-.16,3.463,-.02],[-.049,3.506,.08],[.049,3.421,.201],[.023,3.281,.286]],
    [[.107,3.426,-.069],[.22,3.483,.044],[.251,3.402,.142],[.181,3.276,.242]],
    [[-.115,3.454,-.05],[-.215,3.49,.031],[-.288,3.405,.104],[-.302,3.268,.197]],
    [[.025,3.459,-.049],[-.039,3.511,.008],[-.119,3.427,.17],[-.084,3.282,.284]]
  ];
  frontLocks.forEach((p,i)=>{
    hairClump(p,.036+(i%3)*.006,.019+(i%2)*.003,i%6===0?hairSoft:hairMat);
    // Secondary locks follow the same flow while offsetting the end points;
    // their small rounded sections break up the broad plastic ribbon look.
    for(let j=0;j<3;j++){
      const q=p.map(([x,y,z],k)=>[x+(j-1)*.016+.004*Math.sin(i+k),y+.004*Math.sin(i+j*2+k),z+.013]);
      q[3][0]+=.008*Math.sin(i*1.7+j);q[3][1]-=.012+.013*((i+j)%3);
      hairClump(q,.0068+(j%2)*.0015,.0053,j===1?hairSoft:hairMat);
    }
  });
  // Broad crown and rear locks break the silhouette in every orbit direction.
  for(let i=0;i<20;i++){
    const a=.87+i/19*(Math.PI*2-1.74),si=Math.sin(a),co=Math.cos(a),j=.018*Math.sin(i*1.83);
    hairClump([[si*.06,3.43,co*.05],[si*.234,3.47+j,co*.191],
      [si*(.333+j),3.265,co*.281],[si*.29,3.004+.05*Math.sin(i),co*.25]],
      .045+(i%3)*.008,.019,i%7===0?hairSoft:hairMat);
  }
  // A few deliberately placed flyaways continue the lock's curve.  Avoid a
  // dense wire halo, which reads as noise at the main camera distance.
  const wisps=[
    [[-.20,3.39,.10],[-.27,3.48,.04],[-.30,3.46,.095],[-.294,3.397,.144]],
    [[-.062,3.45,.044],[-.106,3.525,.012],[-.155,3.526,.06],[-.182,3.47,.105]],
    [[.039,3.447,.066],[.11,3.506,.015],[.175,3.485,.055],[.188,3.429,.114]],
    [[.221,3.392,.083],[.303,3.453,.026],[.326,3.419,.064],[.322,3.35,.13]],
    [[-.249,3.304,.161],[-.338,3.356,.095],[-.359,3.332,.145],[-.335,3.256,.174]],
    [[.235,3.257,-.153],[.329,3.322,-.155],[.34,3.28,-.18],[.309,3.225,-.19]]
  ];
  wisps.forEach((p,i)=>tube(p.map(([x,y,z])=>[x,y-2.58,z]),.0016,i%2?hairSoft:hairMat,rig.head,20,4));

  // Embroidery uses a transparent stitched silhouette and a lit relief map.
  // It has no badge disk, border, backplate, or billboard.
  function embroideryTextures(id,color) {
    const mask=document.createElement('canvas');mask.width=mask.height=512;
    const c=mask.getContext('2d');c.strokeStyle='#ffffff';c.fillStyle='#ffffff';
    c.lineWidth=9;c.lineCap='round';c.lineJoin='round';
    const line=(...p)=>{c.beginPath();c.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)c.lineTo(p[i],p[i+1]);c.stroke();};
    if(id==='huawei-ai-support'){
      c.beginPath();c.ellipse(254,228,130,117,-.18,0,Math.PI*2);c.stroke();line(155,314,116,369,201,340);
      c.beginPath();c.arc(254,225,50,-.2,Math.PI*1.85);c.stroke();line(254,200,254,245,277,245);
      for(let i=0;i<7;i++)line(377+i*2,176+i*17,390+i*2,183+i*17);
    }else if(id==='dream-home'){
      line(105,239,252,107,405,238);line(144,218,144,396,366,396,366,218);
      line(207,396,207,303,266,303,266,396);line(300,174,300,117,341,117,341,210);
      c.beginPath();c.arc(253,233,21,0,Math.PI*2);c.stroke();
      line(156,416,348,416);line(114,205,101,190);line(392,162,410,146);
    }else if(id==='nutrition-agent'){
      line(243,413,244,114);
      for(const [y,s] of [[329,-1],[271,1],[209,-1],[156,1]]){
        c.beginPath();c.moveTo(245,y+23);c.bezierCurveTo(245+s*101,y+15,244+s*113,y-71,244+s*108,y-83);
        c.bezierCurveTo(246+s*19,y-77,244+s*10,y-23,245,y+23);c.stroke();
        line(245,y+19,245+s*77,y-52);
      }
    }else if(id==='science-tokyo'){
      line(93,197,93,379,247,413,247,229,93,197);
      line(247,229,402,197,402,379,247,413);
      for(let i=0;i<3;i++){line(119,242+i*39,218,264+i*39);line(274,264+i*39,375,242+i*39);}
      for(let y=0;y<2;y++)for(let x=0;x<2;x++)c.fillRect(191+x*76,73+y*60,51,41);
    }else if(id==='architecture-research'){
      c.lineWidth=6;
      for(let i=0;i<3;i++){const y=174+i*66,w=134-i*11;line(256-w,y,256,y-40,256+w,y);line(256-w-15,y+3,256+w+15,y+3);}
      line(160,179,160,406,353,406,353,179);
      for(let x=0;x<5;x++)line(181+x*36,178,181+x*36,400);
      line(171,285,347,285);line(171,349,347,349);line(109,424,399,424);
      line(102,415,66,393,50,418);line(361,392,392,330,418,332,449,289);
      for(const [x,y] of [[403,329],[437,297],[381,367]]){c.beginPath();c.arc(x,y,23,0,Math.PI*1.8);c.stroke();}
      line(72,447,177,431,315,446,411,433);
    }else if(id==='travel'){
      line(44,369,192,164,228,189,285,97,464,375);
      line(116,280,192,164,199,234,227,218,242,246,285,97,299,204,331,190,369,257);
      for(let i=0;i<3;i++)line(109+i*16,349,191,244+i*21,230,285+i*16);
      line(274,337,302,274,383,361);line(208,373,237,326,270,390);
    }else if(id==='f1'){
      c.beginPath();c.ellipse(270,240,152,135,0,Math.PI*.85,Math.PI*1.99);c.stroke();
      line(409,234,267,235,213,274,373,291,414,269);
      line(137,291,164,350,337,373,376,335);
      c.font='italic bold 88px Georgia,serif';c.fillText('16',180,229);
      line(129,402,393,402);
    }else if(id==='cooking-food'){
      c.beginPath();c.ellipse(249,281,153,42,0,0,Math.PI*2);c.stroke();
      c.beginPath();c.moveTo(97,278);c.bezierCurveTo(122,422,366,422,402,278);c.stroke();
      c.beginPath();c.ellipse(251,416,67,15,0,0,Math.PI*2);c.stroke();
      line(286,264,406,107);line(302,268,427,126);
      for(let i=0;i<3;i++){c.beginPath();c.moveTo(151+i*43,247);c.bezierCurveTo(211+i*43,198,107+i*43,194,167+i*43,132);c.stroke();}
      for(let i=0;i<6;i++){c.beginPath();c.arc(188+i*20,288,18,Math.PI,Math.PI*2);c.stroke();}
    }else if(id==='intj'){
      c.beginPath();c.arc(244,145,52,0,Math.PI*2);c.stroke();
      line(219,150,235,150);line(257,150,273,150);line(235,150,257,150);
      line(188,236,244,211,305,236,328,361,163,361,188,236);
      line(192,243,143,295,93,236);line(300,243,358,272,408,232);
      line(206,362,183,434);line(274,362,298,434);
      line(115,113,126,79,139,113,174,126,139,138,126,174,115,138,81,126,115,113);
    }
    const canvas=document.createElement('canvas');canvas.width=canvas.height=512;const ctx=canvas.getContext('2d');
    ctx.fillStyle=color;ctx.fillRect(0,0,512,512);
    // Fine diagonal stitches are clipped into the design, leaving the cloth clear.
    ctx.lineWidth=1.3;
    for(let i=-512;i<1024;i+=5){
      ctx.strokeStyle='rgba(255,245,211,.36)';ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i+512,512);ctx.stroke();
      ctx.strokeStyle='rgba(15,11,12,.20)';ctx.beginPath();ctx.moveTo(i+2,0);ctx.lineTo(i+514,512);ctx.stroke();
    }
    ctx.globalCompositeOperation='destination-in';ctx.drawImage(mask,0,0);ctx.globalCompositeOperation='source-over';
    const relief=document.createElement('canvas');relief.width=relief.height=512;const rc=relief.getContext('2d');
    rc.fillStyle='#000';rc.fillRect(0,0,512,512);rc.drawImage(mask,0,0);
    rc.globalCompositeOperation='source-atop';rc.strokeStyle='rgba(0,0,0,.28)';rc.lineWidth=1;
    for(let i=-512;i<1024;i+=5){rc.beginPath();rc.moveTo(i,0);rc.lineTo(i+512,512);rc.stroke();}
    return {map:texture(canvas),bump:texture(relief)};
  }
  const pendingFocus=[];
  function embroider(id,color,width,height,surface,parent=group){
    const center=surface(0,0),du=surface(.001,0).sub(center),dv=surface(0,.001).sub(center);
    let normal=du.cross(dv).normalize();
    const q=new THREE.Quaternion().setFromUnitVectors(v3(0,0,1),normal),inv=q.clone().invert();
    const tex=embroideryTextures(id,color);
    const material=mat('#ffffff',.84,{
      map:tex.map,bumpMap:tex.bump,bumpScale:.0045,transparent:true,alphaTest:.15,
      depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1
    });
    const g=grid(28,28,(u,v)=>{
      const p=surface((u-.5)*width,(v-.5)*height);
      return p.sub(center).applyQuaternion(inv);
    });
    const m=add(g,material,parent,'embroidery_'+id);m.position.copy(center);m.quaternion.copy(q);
    m.userData.contentId=id;m.userData.embroidery=true;m.userData.badge=true;
    badgeMeshes.push(m);pendingFocus.push({id,node:m});
  }
  function frontEmbroidery(id,color,x,y,w,h){
    const lower=y<1.48,parent=lower?(x>0?leftPanel:rightPanel):group,offset=lower?1.47:0;
    embroider(id,color,w,h,(u,v)=>v3(x+u,y+v-offset,coatFront(x+u,y+v,lower)+.006),parent);
  }
  frontEmbroidery('huawei-ai-support','#d28a77',.288,2.114,.154,.146);
  frontEmbroidery('nutrition-agent','#a1ad84',-.288,2.106,.14,.18);
  frontEmbroidery('dream-home','#c9bba0',.269,1.183,.178,.188);
  frontEmbroidery('architecture-research','#b4b8bb',-.271,.963,.246,.264);
  frontEmbroidery('travel','#8eb0c5',.288,1.524,.214,.175);
  frontEmbroidery('cooking-food','#d6a475',.289,.855,.169,.18);
  embroider('intj','#c2b4ce',.20,.233,(u,v)=>{
    const x=-.19-u,y=1.973+v;return v3(x,y,coatBack(x,y)-.006);
  });
  for(const config of [
    {id:'f1',side:-1,color:'#c98a70',y:-.21,w:.16,h:.17,parent:rig.rightArm,rx:.165,rz:.16},
    {id:'science-tokyo',side:1,color:'#c8bea5',y:-.225,w:.17,h:.205,parent:rig.leftForearm,rx:.135,rz:.14}
  ]){
    embroider(config.id,config.color,config.w,config.h,(u,v)=>{
      const a=config.side*.94+u/config.rx,y=config.y+v;
      return v3(Math.sin(a)*(config.rx+.004),y,Math.cos(a)*(config.rz+.004));
    },config.parent);
  }
  rig.leftArm.rotation.z=-.038;rig.leftArm.rotation.x=.015;
  rig.rightArm.rotation.z=.065;rig.rightArm.rotation.x=-.025;
  rig.leftForearm.rotation.x=-.085;rig.rightForearm.rotation.x=.025;
  rig.leftForearm.rotation.z=-.035;
  group.updateMatrixWorld(true);
  for(const {id,node} of pendingFocus){
    const position=node.getWorldPosition(v3()),normal=v3(0,0,1).applyQuaternion(node.getWorldQuaternion(new THREE.Quaternion())).normalize();
    focusPoints[id]={position,normal,node};
  }
  for(const object of Object.values(rig).flat()){
    object.userData.restRotation=v3(object.rotation.x,object.rotation.y,object.rotation.z);
    object.userData.restPosition=object.position.clone();
  }
  return {
    group,badgeMeshes,focusPoints,rig,
    dispose(){geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());skeletons.forEach(s=>s.dispose());}
  };
}

