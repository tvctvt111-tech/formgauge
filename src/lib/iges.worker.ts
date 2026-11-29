import factory from 'occt-import-js';
import wasm from 'occt-import-js/dist/occt-import-js.wasm?url';
import { selectMesh } from './iges-budget';

self.onmessage = async ({data}: MessageEvent<ArrayBuffer>) => {
  try {
    const occt = await factory({locateFile:()=>wasm});
    const source=new Uint8Array(data);
    const choice=selectMesh((setting,attempt)=>{
      if(attempt>0)self.postMessage({stage:'retry'});
      const result=occt.ReadIgesFile(source,{
        linearUnit:'millimeter',linearDeflectionType:'absolute_value',linearDeflection:setting.linear,angularDeflection:setting.angular,
      });
      if(!result.success)return null;
      return {parts:result.meshes,
        positionCount:result.meshes.reduce((n,m)=>n+m.attributes.position.array.length,0),
        indexCount:result.meshes.reduce((n,m)=>n+m.index.array.length,0)};
    });
    if(choice.kind==='empty')return self.postMessage({error:'IGES 표면을 읽지 못했어요. CAD에서 표면 또는 솔리드로 다시 내보내 주세요.'});
    if(choice.kind==='oversized')return self.postMessage({error:'자동으로 세밀도를 낮춰도 처리 한도를 넘었어요. CAD에서 비교에 필요한 표면만 선택해 다시 내보내 주세요.'});
    const {parts,positionCount,indexCount}=choice.mesh;
    const vertices=new Float32Array(positionCount), ids=new Uint32Array(indexCount);
    let p=0,j=0;
    for(const m of parts){
      vertices.set(m.attributes.position.array,p);
      for(const id of m.index.array) ids[j++]=id+p/3;
      p+=m.attributes.position.array.length;
    }
    self.postMessage({vertices,ids,deflection:choice.deflection},{transfer:[vertices.buffer,ids.buffer]});
  } catch (error) {
    self.postMessage({error:error instanceof WebAssembly.RuntimeError
      ?'모델을 변환하는 중 브라우저의 처리 한도에 도달했어요. 다른 탭을 닫거나 필요한 표면만 내보내 다시 시도해 주세요.'
      :'IGES에서 표면을 읽지 못했어요. CAD에서 표면 또는 솔리드로 다시 내보내 주세요.'});
  }
};
