/** Map a real DOM screen into the four corners of the portrait monitor. */
export function positionDeskScreen(frame,screen,{source=[[1071,300],[1193,289],[1186,502],[1070,516]],sourceWidth=1586,sourceHeight=992,width=300,height=540}={}){
  function update(){
    const w=frame.clientWidth/sourceWidth,h=frame.clientHeight/sourceHeight;
    const [p0,p1,p2,p3]=source.map(([x,y])=>[x*w,y*h]);
    const dx1=p1[0]-p2[0],dx2=p3[0]-p2[0],dx3=p0[0]-p1[0]+p2[0]-p3[0];
    const dy1=p1[1]-p2[1],dy2=p3[1]-p2[1],dy3=p0[1]-p1[1]+p2[1]-p3[1];
    const denominator=dx1*dy2-dx2*dy1;
    const g=(dx3*dy2-dx2*dy3)/denominator,j=(dx1*dy3-dx3*dy1)/denominator;
    const a=p1[0]-p0[0]+g*p1[0],b=p3[0]-p0[0]+j*p3[0];
    const d=p1[1]-p0[1]+g*p1[1],e=p3[1]-p0[1]+j*p3[1];
    screen.style.transform=`matrix3d(${a/width},${d/width},0,${g/width},${b/height},${e/height},0,${j/height},0,0,1,0,${p0[0]},${p0[1]},0,1)`;
  }
  const observer=new ResizeObserver(update);observer.observe(frame);update();
  return ()=>observer.disconnect();
}
