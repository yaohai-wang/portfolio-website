import * as THREE from './vendor/three.module.js';

/** Art-directed torn opening: actual depth, a deformed rim and a dark throat.
 * It is not a simulation of an astrophysical black hole.
 */
export function createPortal() {
  const group=new THREE.Group();group.name='TornPortal';group.position.set(0,1.78,-.46);
  const count=128,resources=[],uniform={time:{value:0},opacity:{value:0}};
  const throatMat=new THREE.ShaderMaterial({uniforms:uniform,
    vertexShader:'varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 p;uniform float time;uniform float opacity;void main(){float r=length(p);float a=atan(p.y,p.x);float spiral=sin(a*5.+r*32.-time*.72)*.5+.5;float rim=pow(smoothstep(.38,1.,r),4.);vec3 col=mix(vec3(.008,.010,.018),vec3(.05,.07,.105),rim*(.35+spiral*.35));gl_FragColor=vec4(col,opacity);}',
    transparent:true,side:THREE.DoubleSide,depthWrite:true});
  const throatGeo=new THREE.BufferGeometry(),throatPositions=new Float32Array((count+1)*3),throatUV=new Float32Array((count+1)*2),throatIndices=[];
  throatUV[0]=throatUV[1]=.5;
  for(let i=0;i<count;i++){const a=i/count*Math.PI*2;throatUV[(i+1)*2]=.5+Math.cos(a)*.5;throatUV[(i+1)*2+1]=.5+Math.sin(a)*.5;throatIndices.push(0,i+1,(i+1)%count+1);}
  throatGeo.setAttribute('position',new THREE.BufferAttribute(throatPositions,3));throatGeo.setAttribute('uv',new THREE.BufferAttribute(throatUV,2));throatGeo.setIndex(throatIndices);
  const throat=new THREE.Mesh(throatGeo,throatMat);throat.renderOrder=1;group.add(throat);
  function rimLayer(width,color,opacity){
    const geo=new THREE.BufferGeometry(),pos=new Float32Array((count+1)*6),uv=new Float32Array((count+1)*4),idx=[];
    for(let i=0;i<=count;i++){uv[i*4]=uv[i*4+2]=i/count;uv[i*4+1]=0;uv[i*4+3]=1;if(i<count){const n=i*2;idx.push(n,n+1,n+2,n+1,n+3,n+2);}}
    geo.setAttribute('position',new THREE.BufferAttribute(pos,3));geo.setAttribute('uv',new THREE.BufferAttribute(uv,2));geo.setIndex(idx);
    const mat=new THREE.ShaderMaterial({uniforms:{color:{value:new THREE.Color(color)},opacity:{value:0}},
      vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:'varying vec2 v;uniform vec3 color;uniform float opacity;void main(){float feather=sin(v.y*3.14159265);gl_FragColor=vec4(color,pow(feather,1.2)*opacity);}',
      side:THREE.DoubleSide,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
    const mesh=new THREE.Mesh(geo,mat);mesh.renderOrder=3;group.add(mesh);resources.push(geo,mat);return {geo,mat,width,opacity};
  }
  const layers=[rimLayer(.075,0x7ba8bd,.22),rimLayer(.020,0xb9d9e2,.72),rimLayer(.007,0xf4f5e9,.88)];
  const sleeveGeo=new THREE.BufferGeometry(),sleevePos=new Float32Array((count+1)*6),sleeveIndex=[];
  for(let i=0;i<count;i++){const n=i*2;sleeveIndex.push(n,n+1,n+2,n+1,n+3,n+2);}
  sleeveGeo.setAttribute('position',new THREE.BufferAttribute(sleevePos,3));sleeveGeo.setIndex(sleeveIndex);
  const sleeveMat=new THREE.MeshStandardMaterial({color:0x101724,roughness:.76,metalness:.25,side:THREE.DoubleSide,transparent:true});
  group.add(new THREE.Mesh(sleeveGeo,sleeveMat));resources.push(throatGeo,throatMat,sleeveGeo,sleeveMat);
  function outline(a,opening,t){const c=Math.cos(a),s=Math.sin(a),rough=1+.018*Math.sin(a*13+.4)+.011*Math.sin(a*29+1.4)+.006*Math.sin(a*47+t*.6),pinch=.83+.17*Math.pow(Math.abs(c),.4);return [c*(.022+opening*1.22)*rough*pinch,s*(.13+Math.pow(opening,.18)*1.78)*rough];}
  function update({opening=0,opacity=1,time=0,depth=0}={}){
    group.visible=opacity>.002&&opening>.0001;if(!group.visible)return;uniform.time.value=time;uniform.opacity.value=opacity;
    throatPositions[0]=throatPositions[1]=0;throatPositions[2]=-.11-depth*.95;
    for(let i=0;i<count;i++){const [x,y]=outline(i/count*Math.PI*2,opening,time),n=(i+1)*3;throatPositions[n]=x;throatPositions[n+1]=y;throatPositions[n+2]=-.012-depth*.95;}
    throatGeo.attributes.position.needsUpdate=true;throatGeo.computeBoundingSphere();
    for(const layer of layers){const pos=layer.geo.attributes.position.array;layer.mat.uniforms.opacity.value=opacity*layer.opacity;for(let i=0;i<=count;i++){const a=(i%count)/count*Math.PI*2,[x,y]=outline(a,opening,time),n=i*6,width=layer.width*(.65+.35*opening),nx=Math.cos(a),ny=Math.sin(a);pos[n]=x-nx*width*.35;pos[n+1]=y-ny*width*.35;pos[n+2]=.003;pos[n+3]=x+nx*width;pos[n+4]=y+ny*width;pos[n+5]=.004+Math.sin(a*7)*width*.35;}layer.geo.attributes.position.needsUpdate=true;layer.geo.computeBoundingSphere();}
    for(let i=0;i<=count;i++){const a=(i%count)/count*Math.PI*2,[x,y]=outline(a,opening,time),n=i*6;sleevePos[n]=x;sleevePos[n+1]=y;sleevePos[n+2]=-.005;sleevePos[n+3]=x;sleevePos[n+4]=y;sleevePos[n+5]=-.15-depth*.95;}
    sleeveMat.opacity=opacity;sleeveGeo.attributes.position.needsUpdate=true;sleeveGeo.computeVertexNormals();sleeveGeo.computeBoundingSphere();
  }
  update();return {group,update,dispose(){resources.forEach(x=>x.dispose());group.removeFromParent();}};
}
