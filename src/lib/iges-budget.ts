export const meshSettings = [
  { linear:.025, angular:.12 },
  { linear:.06, angular:.20 },
  { linear:.12, angular:.30 },
  { linear:.25, angular:.45 },
  { linear:.50, angular:.65 },
] as const;

export function selectMesh<T>(read:(setting:(typeof meshSettings)[number],attempt:number)=>{
  parts:T; positionCount:number; indexCount:number;
}|null, limits={vertices:1200000,triangles:2000000}) {
  let oversized=false;
  for(const [attempt,setting] of meshSettings.entries()){
    const mesh=read(setting,attempt);
    if(!mesh || mesh.positionCount===0 || mesh.indexCount===0){
      if(!oversized)return {kind:'empty'} as const;
      continue;
    }
    if(mesh.positionCount>limits.vertices*3 || mesh.indexCount>limits.triangles*3){oversized=true;continue;}
    return {kind:'ok',mesh,deflection:setting.linear} as const;
  }
  return {kind:'oversized'} as const;
}
