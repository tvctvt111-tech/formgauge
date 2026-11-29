declare module 'occt-import-js' {
  export default function factory(config:{locateFile:()=>string}):Promise<{
    ReadIgesFile(data:Uint8Array, options:Record<string,string|number>):{success:boolean;meshes:import('./cad').Parts};
  }>;
}
