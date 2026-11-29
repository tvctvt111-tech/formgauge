import * as T from 'three';
import { MeshBVH } from 'three-mesh-bvh';

export type Axis = 'x' | 'y' | 'z';
export type Model = { name: string; geometry: T.BufferGeometry; demo?: boolean; deflection?: number };
export type Parts = { attributes: { position: { array: number[] }; normal?: { array: number[] } }; index: { array: number[] } }[];
export const maxIgesMB = 100;

function example(compare: boolean): Model {
  const rings = [[1,0],[.983,0],[.957,0],[.935,2],[.914,8],[.88,24],[.846,33],[.817,35],[.784,34],[.746,29],[.706,15],[.678,9],[.65,7],[.595,7],[.53,8],[.45,11],[.35,13],[.25,14],[.15,15],[.055,15],[.0001,15]];
  const pos = [], indices = [], count = 144;
  for (const [r, h] of rings) for (let i=0;i<count;i++) {
    const a = i/count*Math.PI*2, c = Math.cos(a), s = Math.sin(a), p = .46;
    const x = Math.sign(c)*Math.pow(Math.abs(c),p)*r*(302+24*s) + 29*s*r;
    const y = Math.sign(s)*Math.pow(Math.abs(s),p)*r*(173-18*c) + 11*c*r;
    const base = h + (r<.8 ? (1-r)*7*Math.sin(x/92) : 0) + 5*r*Math.cos(a*2) + 3*r*Math.sin(a*3);
    const d = .18*Math.sin(x/41+y/65)+.85*Math.exp(-((x-170)**2/12500+(y+65)**2/13000)) - .76*Math.exp(-((x+140)**2/9000+(y-65)**2/11000)) + .38*Math.sin(x/110-y/55)*r;
    pos.push(x,y,base + (compare ? d : 0));
  }
  for(let j=0;j<rings.length-1;j++) for(let i=0;i<count;i++) {
    const a=j*count+i,b=j*count+(i+1)%count;
    indices.push(a,b,a+count,b,b+count,a+count);
  }
  for(let i=1;i<count-1;i++) indices.push((rings.length-1)*count,(rings.length-1)*count+i,(rings.length-1)*count+i+1);
  const geometry = new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(pos,3)).setIndex(indices);
  geometry.computeVertexNormals(); geometry.computeBoundingBox();
  return { name: compare ? 'panel_revB.igs' : 'die_master.igs', geometry, demo: true };
}
export const demo = [example(false), example(true)] as const;

export async function importModel(file: File,onRetry?:()=>void): Promise<Model> {
  if (!/\.(igs|iges)$/i.test(file.name)) throw Error('.igs 또는 .iges 파일을 선택해 주세요.');
  if (file.size > maxIgesMB * 1024 ** 2) throw Error(`${maxIgesMB} MB 이하의 IGES 파일을 선택해 주세요.`);
  const bytes = await file.arrayBuffer();
  const worker = new Worker(new URL('./iges.worker.ts', import.meta.url), {type:'module'});
  const {vertices,ids,deflection} = await new Promise<{vertices:Float32Array;ids:Uint32Array;deflection:number}>((resolve, reject) => {
    const timer = setTimeout(() => { worker.terminate(); reject(Error('변환 시간이 초과됐어요. CAD에서 비교에 필요한 표면만 선택해 다시 내보내 주세요.')); }, 240000);
    const close = () => { clearTimeout(timer); worker.terminate(); };
    worker.onmessage = ({data}) => {
      if(data.stage==='retry'){onRetry?.();return;}
      close();if(data.error) reject(Error(data.error)); else resolve(data);
    };
    worker.onerror = () => { close(); reject(Error('IGES 파일을 열지 못했어요. 파일 형식을 확인해 주세요.')); };
    worker.postMessage(bytes,[bytes]);
  });
  const geometry = new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(vertices,3)).setIndex(new T.BufferAttribute(ids,1));
  geometry.computeVertexNormals(); geometry.computeBoundingBox();
  return {name:file.name,geometry,deflection};
}

const meshTrees=new WeakMap<T.BufferGeometry,MeshBVH>();
function meshTree(geometry:T.BufferGeometry){
  let tree=meshTrees.get(geometry);
  if(!tree){tree=new MeshBVH(geometry,{indirect:true});meshTrees.set(geometry,tree);}
  return tree;
}

export function deviations(ref?: Model, cmp?: Model) {
  if(!ref || !cmp) return null;
  const g = ref.geometry, pos = cmp.geometry.attributes.position, bvh=meshTree(g);
  const normal=new T.Vector3(), delta=new T.Vector3(), hit={point:new T.Vector3(),distance:0,faceIndex:0};
  const values=new Float32Array(pos.count), triangle=new T.Triangle(), v=g.attributes.position, idx=g.index!, p=new T.Vector3();
  const byAxis={x:{min:Infinity,max:-Infinity},y:{min:Infinity,max:-Infinity},z:{min:Infinity,max:-Infinity}};
  const axes=['x','y','z'] as const;
  const measure=(p:T.Vector3,collectAxes:boolean)=>{
    const nearest=bvh.closestPointToPoint(p,hit);
    if(!nearest) return NaN;
    const f=nearest.faceIndex*3;
    triangle.a.fromBufferAttribute(v,idx.getX(f)); triangle.b.fromBufferAttribute(v,idx.getX(f+1)); triangle.c.fromBufferAttribute(v,idx.getX(f+2));
    triangle.getNormal(normal);
    delta.subVectors(p,nearest.point);
    if(collectAxes)for(const axis of axes){
      const range=byAxis[axis];
      range.min=Math.min(range.min,delta[axis]);
      range.max=Math.max(range.max,delta[axis]);
    }
    return nearest.distance*(delta.dot(normal)<0?-1:1);
  };
  let min=Infinity,max=-Infinity,squares=0;
  for(let i=0;i<pos.count;i++){
    const d=measure(p.fromBufferAttribute(pos,i),true);
    values[i]=d; min=Math.min(min,d); max=Math.max(max,d); squares+=d*d;
  }
  return {values,min,max,rms:Math.sqrt(squares/values.length),byAxis,at:(p:T.Vector3)=>measure(p,false)};
}

export const palette = ['#2757cc','#3886ed','#35c2d8','#53cb8a','#e8df4f','#f39439','#e64d43'];
const colors = palette.map(p=>new T.Color(p));
export function colorize(values: Float32Array, range: number) {
  const data=new Float32Array(values.length*3), c=new T.Color();
  values.forEach((d,i)=>{
    const x=T.MathUtils.clamp(d/range/2+.5,0,1)*6, j=Math.min(5,Math.floor(x));
    c.copy(colors[j]).lerp(colors[j+1],x-j).toArray(data,i*3);
  });
  return new T.BufferAttribute(data,3);
}

export type Segment = [T.Vector3,T.Vector3];
export function section(model: Model | undefined, axis: Axis, value: number): Segment[] {
  if(!model) return [];
  const result:Segment[]=[];
  meshTree(model.geometry).shapecast({intersectsBounds:box=>box.min[axis]<=value&&box.max[axis]>value,intersectsTriangle:triangle=>{
    const points=[triangle.a,triangle.b,triangle.c];
    const hits:T.Vector3[]=[];
    for(let j=0;j<3;j++){
      const p=points[j],q=points[(j+1)%3],d=p[axis]-value,e=q[axis]-value;
      if((d<=0 && e>0)||(e<=0 && d>0)) hits.push(p.clone().lerp(q,d/(d-e)));
    }
    if(hits.length===2 && hits[0].distanceToSquared(hits[1])>1e-16) result.push([hits[0],hits[1]]);
    return false;
  }});
  return result;
}
