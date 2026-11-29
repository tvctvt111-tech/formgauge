import { useEffect, useRef, useState } from 'react';
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { colorize, type Axis, type Model, type Segment } from '../lib/cad';

type Preview = { base?:Model; cmp?:Model; visible:[boolean,boolean]; mode:string; values?:Float32Array; scale:number; axis:Axis; plane:number; cuts:[Segment[],Segment[]]; measuring:boolean; probing:boolean; probe?:T.Vector3; points:T.Vector3[]; onPick:(p:T.Vector3,model:number)=>void; command:{action:string; id:number} };
type Rig = { renderer:T.WebGLRenderer; scene:T.Scene; camera:T.PerspectiveCamera; controls:OrbitControls; layer:T.Group; overlay:T.Group; render:()=>void; meshes:T.Mesh[]; size:number; center:T.Vector3 };
const iso = new T.Vector3(.62,-1.3,1.32).normalize();
function clean(group:T.Group) {
  group.traverse(o=>{
    if(o instanceof T.Mesh || o instanceof T.Line || o instanceof T.GridHelper) {
      o.geometry.dispose();
      (Array.isArray(o.material)?o.material:[o.material]).forEach((m:T.Material)=>m.dispose());
    }
  });
  group.clear();
}

export default function CadView(props:Preview) {
  const el=useRef<HTMLDivElement>(null), triad=useRef<SVGSVGElement>(null), rig=useRef<Rig|null>(null), latest=useRef(props);
  latest.current=props;
  const [unsupported,setUnsupported]=useState(false);
  useEffect(()=>{
    const host=el.current!;
    let renderer:T.WebGLRenderer;
    try { renderer=new T.WebGLRenderer({antialias:true,alpha:true}); } catch { setUnsupported(true); return; }
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));
    renderer.setClearColor(0x000000,0);
    host.appendChild(renderer.domElement);
    const scene=new T.Scene(), layer=new T.Group(), overlay=new T.Group(), camera=new T.PerspectiveCamera(34,1,.1,1000000);
    camera.up.set(0,0,1);
    const controls=new OrbitControls(camera,renderer.domElement);
    controls.listenToKeyEvents(host);
    const rotation=new T.Quaternion(), basis=[new T.Vector3(1,0,0),new T.Vector3(0,1,0),new T.Vector3(0,0,1)], projected=new T.Vector3();
    const render=()=>{
      renderer.render(scene,camera);
      rotation.copy(camera.quaternion).invert();
      triad.current?.querySelectorAll('g').forEach((group,i)=>{
        projected.copy(basis[i]).applyQuaternion(rotation);
        group.firstElementChild?.setAttribute('d',`M36 33L${36+21*projected.x} ${33-21*projected.y}`);
        const text=group.lastElementChild!;
        text.setAttribute('x',String(36+27*projected.x));text.setAttribute('y',String(36-27*projected.y));
        group.style.opacity=projected.x**2+projected.y**2>.025?'1':'0';
      });
    };
    controls.addEventListener('change',render);
    scene.add(layer,overlay,new T.HemisphereLight(0xf0fcff,0x56747b,2.15));
    const light=new T.DirectionalLight(0xffffff,2.45); light.position.set(-300,-380,620); scene.add(light);
    rig.current={scene,renderer,camera,controls,layer,overlay,render,meshes:[],size:1,center:new T.Vector3()};
    const resize=()=>{ const w=host.clientWidth,h=host.clientHeight; if(!w||!h)return; renderer.setSize(w,h); camera.aspect=w/h; camera.updateProjectionMatrix(); render(); };
    const observer=new ResizeObserver(resize); observer.observe(host); resize();
    const down = new T.Vector2();
    const start=(e:PointerEvent)=>down.set(e.clientX,e.clientY);
    const hitTest=(position:T.Vector2)=>{
      const ray=new T.Raycaster(); ray.setFromCamera(position,camera);
      const hit=ray.intersectObjects(rig.current?.meshes??[],false)[0];
      if(hit)latest.current.onPick(hit.point,hit.object.userData.model);
    };
    const pick=(e:PointerEvent)=>{
      if((!latest.current.measuring&&!latest.current.probing) || e.button!==0 || down.distanceTo(new T.Vector2(e.clientX,e.clientY))>5)return;
      const rect=renderer.domElement.getBoundingClientRect();
      hitTest(new T.Vector2((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2));
    };
    const keyboard=(event:KeyboardEvent)=>{if(event.key==='Enter'&&(latest.current.measuring||latest.current.probing)){event.preventDefault();hitTest(new T.Vector2());}};
    host.addEventListener('keydown',keyboard);
    renderer.domElement.addEventListener('pointerdown',start); renderer.domElement.addEventListener('pointerup',pick);
    return()=>{ observer.disconnect(); host.removeEventListener('keydown',keyboard); controls.dispose(); clean(layer);clean(overlay); renderer.dispose(); renderer.domElement.remove(); rig.current=null; };
  },[]);

  const {base,cmp,mode,visible,scale,values,axis,plane,cuts,points,probe,command}=props;
  useEffect(()=>{
    const r=rig.current; if(!r)return;
    const bounds=new T.Box3(); [base,cmp].forEach(m=>{if(m?.geometry.boundingBox)bounds.union(m.geometry.boundingBox);});
    if(bounds.isEmpty())return;
    bounds.getCenter(r.center); r.size=Math.max(bounds.getSize(new T.Vector3()).length(),.001);
    const {camera,controls}=r;
    camera.near=r.size*.001; camera.far=r.size*80; camera.updateProjectionMatrix();
    controls.target.copy(r.center); controls.maxDistance=r.size*12; controls.minDistance=r.size*.025;
    camera.position.copy(r.center).addScaledVector(iso,r.size*1.37/Math.min(1,camera.aspect)); controls.update(); r.render();
  },[base,cmp]);

  useEffect(()=>{
    const r=rig.current; if(!r)return;
    clean(r.layer); r.meshes=[];
    const bounds=new T.Box3();
    [base,cmp].forEach(m=>{if(m?.geometry.boundingBox)bounds.union(m.geometry.boundingBox);});
    if(bounds.isEmpty()){r.render();return;}
    const layer=r.layer, size=r.size, center=r.center;
    const grid=new T.GridHelper(size*2.55,32,0xa4b9ce,0xc3d3e2); grid.rotation.x=Math.PI/2; grid.position.set(center.x,center.y,bounds.min.z-size*.14);
    (grid.material as T.Material).transparent=true; (grid.material as T.Material).opacity=.42; layer.add(grid);
    [base,cmp].forEach((m,i)=>{
      if(!m || !visible[i] || (mode==='편차 맵' && i===0 && cmp && visible[1]))return;
      const source=m.geometry;
      const g=new T.BufferGeometry().setIndex(source.index).setAttribute('position',source.attributes.position).setAttribute('normal',source.attributes.normal);
      g.boundingBox=source.boundingBox;
      const heat=i===1 && mode==='편차 맵' && !!values;
      if(heat)g.setAttribute('color',colorize(values!,scale));
      const overlap=mode==='겹쳐 보기'&&i===1&&visible[0]&&!!base;
      const mesh=new T.Mesh(g,new T.MeshStandardMaterial({ color:heat?0xd5d5d5:i===0?0x7396c2:0x35b4ae, vertexColors:heat, side:T.DoubleSide, roughness:.75, metalness:.05, wireframe:mode==='와이어프레임', transparent:overlap, opacity:overlap?.6:1, polygonOffset:overlap, polygonOffsetFactor:-1 }));
      mesh.userData.model=i;
      layer.add(mesh); r.meshes.push(mesh);
      if(mode!=='와이어프레임' && g.index!.count<=450000){
        const edge=new T.LineSegments(new T.EdgesGeometry(g,22),new T.LineBasicMaterial({color:0x224b66,transparent:true,opacity:.18})); layer.add(edge);
      }
    });
    r.render();
  },[base,cmp,mode,visible,values,scale]);
  useEffect(()=>{
    const r=rig.current; if(!r)return;
    const {overlay:layer,size,center}=r;
    clean(layer);
    const bounds=new T.Box3();
    [base,cmp].forEach(m=>{if(m?.geometry.boundingBox)bounds.union(m.geometry.boundingBox);});
    if(bounds.isEmpty()){r.render();return;}
    const span=bounds.getSize(new T.Vector3());
    if(mode==='편차 맵' || mode==='단면 보기'){
      const planeWidth=axis==='x'?span.y:span.x, planeHeight=axis==='z'?span.y:span.z;
      const g=new T.PlaneGeometry(Math.max(planeWidth*1.12,size*.13),Math.max(planeHeight*1.24,size*.18));
      const p=new T.Mesh(g,new T.MeshBasicMaterial({color:0x7c5eed,side:T.DoubleSide,transparent:true,opacity:mode==='단면 보기'?.12:.06,depthWrite:false}));
      p.position.copy(center); p.position[axis]=plane;
      if(axis==='x')p.rotation.set(Math.PI/2,0,Math.PI/2); if(axis==='y')p.rotation.x=Math.PI/2;
      const border=new T.LineSegments(new T.EdgesGeometry(g),new T.LineDashedMaterial({color:0x7564d7,dashSize:size*.011,gapSize:size*.007,opacity:.68,transparent:true})); border.computeLineDistances(); p.add(border); layer.add(p);
      cuts.forEach((s,i)=>{
        if(!visible[i] || (mode==='편차 맵'&&i===0&&cmp&&visible[1]))return;
        const line=new T.LineSegments(new T.BufferGeometry().setFromPoints(s.flat()),new T.LineBasicMaterial({color:mode==='편차 맵'?0xeee6ff:i?0x089b93:0x5a75e1,depthTest:mode!=='단면 보기'}));
        line.renderOrder=2; layer.add(line);
      });
    }
    points.forEach(point=>{
      const ball=new T.Mesh(new T.SphereGeometry(size*.009,16,12),new T.MeshBasicMaterial({color:0xffa043,depthTest:false})); ball.position.copy(point); ball.renderOrder=4; layer.add(ball);
    });
    if(points.length===2){const line=new T.Line(new T.BufferGeometry().setFromPoints(points),new T.LineBasicMaterial({color:0xf78a25,depthTest:false})); line.renderOrder=3; layer.add(line);}
    if(probe){
      const marker=new T.Mesh(new T.SphereGeometry(size*.009,16,12),new T.MeshBasicMaterial({color:0xffa043,depthTest:false}));
      marker.position.copy(probe);marker.renderOrder=4;layer.add(marker);
    }
    r.render();
  },[base,cmp,mode,visible,axis,plane,cuts,points,probe]);
  useEffect(()=>{
    const r=rig.current; if(!r || !command.id)return;
    const {camera,controls,size,center}=r;
    if(command.action==='in'||command.action==='out'){
      camera.position.sub(controls.target).multiplyScalar(command.action==='in'?.8:1.25).add(controls.target);
    } else {
      const direction=command.action==='top'?new T.Vector3(0,-.0001,1):command.action==='front'?new T.Vector3(0,-1,.0001):iso;
      controls.target.copy(center); camera.position.copy(center).addScaledVector(direction,size*1.37/Math.min(1,camera.aspect));
    }
    controls.update();r.render();
  },[command]);
  return <div ref={el} tabIndex={0} role="region" className={'fg-canvas'+(props.measuring||props.probing?' is-measuring':'')} aria-label="3D 모델. 방향키로 화면 이동, 편차 맵과 측정 모드에서는 Enter로 화면 중앙의 점 선택">{unsupported?<p className="fg-webgl">3D 보기를 사용하려면 WebGL을 지원하는 브라우저에서 열어 주세요.</p>:<svg ref={triad} className="fg-triad" viewBox="0 0 73 67" aria-hidden="true"><g stroke="#dc6369" fill="#bd4b52"><path/><text textAnchor="middle">X</text></g><g stroke="#2a9e79" fill="#218060"><path/><text textAnchor="middle">Y</text></g><g stroke="#4479cb" fill="#4479cb"><path/><text textAnchor="middle">Z</text></g><circle cx="36" cy="33" r="2.4" fill="#526b84"/></svg>}</div>;
}
