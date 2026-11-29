import { useId, useMemo, useRef, useState } from 'react';
import { Activity, Box, ChevronDown, Crosshair, Download, Eye, EyeOff, FileBox, Focus, Grid3X3, Layers3, LockKeyhole, Minus, Mouse, Plus, RotateCcw, Ruler, ScanLine, Upload, X } from 'lucide-react';
import type { Vector3 } from 'three';
import { demo, deviations, importModel, maxIgesMB, palette, section, type Axis, type Model, type Segment } from '../lib/cad';
import CadView from './CadView';
import './formgauge.css';

const modes = [{name:'편차 맵',icon:Activity},{name:'겹쳐 보기',icon:Layers3},{name:'단면 보기',icon:ScanLine},{name:'와이어프레임',icon:Grid3X3}];
const axes=['x','y','z'] as const;
const fmt=(n:number, digits=3)=>n.toFixed(digits);
const sign=(n:number, digits=3)=>`${n>=0?'+':'−'}${Math.abs(n).toFixed(digits)}`;

function Profile({cuts,axis}:{cuts:[Segment[],Segment[]];axis:Axis}) {
  const clip=useId();
  const [view,setView]=useState({zoom:1,x:.5,y:.5});
  const [u,v]=axes.filter(a=>a!==axis);
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
  cuts.forEach(set=>set.forEach(s=>s.forEach(p=>{minX=Math.min(minX,p[u]);maxX=Math.max(maxX,p[u]);minY=Math.min(minY,p[v]);maxY=Math.max(maxY,p[v]);})));
  if(!Number.isFinite(minX)) return <div className="fg-no-profile">이 위치에 단면이 없어요. 절단면 위치를 옮겨 보세요.</div>;
  const px=Math.max((maxX-minX)*.055,.01),py=Math.max((maxY-minY)*.18,.01); minX-=px; maxX+=px; minY-=py; maxY+=py;
  const {zoom}=view, half=.5/zoom;
  const clamp=(n:number)=>Math.min(1-half,Math.max(half,n));
  const cx=clamp(view.x),cy=clamp(view.y),dx=maxX-minX,dy=maxY-minY;
  minX+=dx*(cx-half);maxX=minX+dx/zoom;minY+=dy*(cy-half);maxY=minY+dy/zoom;
  const sx=(x:number)=>62+(x-minX)/(maxX-minX)*715,sy=(y:number)=>113-(y-minY)/(maxY-minY)*97;
  const gridX=Array.from({length:7},(_,i)=>minX+(maxX-minX)*i/6),gridY=Array.from({length:4},(_,i)=>minY+(maxY-minY)*i/3);
  const digits=(span:number)=>Math.min(7,Math.max(1,Math.ceil(-Math.log10(span/7))+1));
  const step=(direction:number)=>setView({zoom:Math.max(1,Math.min(16,zoom*2**direction)),x:cx,y:cy});
  return <>
    <div className="fg-profile-tools"><span>{zoom===1?'그래프에서 확대할 위치를 선택하세요.':'그래프를 클릭하거나 방향키로 확대 위치를 옮기세요.'}</span><div><button className="fg-icon" type="button" aria-label="단면 확대" title="단면 확대" onClick={()=>step(1)} disabled={zoom===16}><Plus size={15}/></button><output aria-label="단면 확대 배율">{zoom}×</output><button className="fg-icon" type="button" aria-label="단면 축소" title="단면 축소" onClick={()=>step(-1)} disabled={zoom===1}><Minus size={15}/></button><button className="fg-icon" type="button" aria-label="단면 확대 초기화" title="단면 확대 초기화" onClick={()=>setView({zoom:1,x:.5,y:.5})} disabled={zoom===1}><RotateCcw size={14}/></button></div></div>
    <svg className="fg-chart fg-chart-interactive" viewBox="0 0 820 147" role="img" tabIndex={0} aria-label={`${axis.toUpperCase()}축 단면, ${zoom}배. 방향키로 확대 위치를 이동합니다.`} onKeyDown={e=>{
      const offset:Record<string,[number,number]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]};
      if(zoom===1||!offset[e.key])return;
      e.preventDefault();const [x,y]=offset[e.key];setView({zoom,x:clamp(cx+x*.25/zoom),y:clamp(cy+y*.25/zoom)});
    }} onClick={e=>{
      const svg=e.currentTarget,matrix=svg.getScreenCTM();if(!matrix)return;
      const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
      if(point.x<62||point.x>777||point.y<16||point.y>113)return;
      setView({zoom:Math.max(zoom,2),x:cx+((point.x-62)/715-.5)/zoom,y:cy+((113-point.y)/97-.5)/zoom});
    }}>
    <defs><clipPath id={clip}><rect x="62" y="16" width="715" height="97"/></clipPath></defs>
    {gridY.map(y=><g key={y}><path d={`M62 ${sy(y)}H777`} /><text x="52" y={sy(y)+3.5} textAnchor="end">{fmt(y,digits(maxY-minY))}</text></g>)}
    {gridX.map(x=><g key={x}><path d={`M${sx(x)} 16V113`} /><text x={sx(x)} y="131" textAnchor="middle">{fmt(x,digits(maxX-minX))}</text></g>)}
    <text x="9" y="19">{v.toUpperCase()}</text><text x="798" y="131">{u.toUpperCase()}</text>
    <g clipPath={`url(#${clip})`}>{cuts.map((set,i)=><path key={i} className={i?'cmp':'ref'} d={set.filter(([a,b])=>Math.max(a[u],b[u])>=minX&&Math.min(a[u],b[u])<=maxX&&Math.max(a[v],b[v])>=minY&&Math.min(a[v],b[v])<=maxY).map(([a,b])=>`M${sx(a[u]).toFixed(2)} ${sy(a[v]).toFixed(2)}L${sx(b[u]).toFixed(2)} ${sy(b[v]).toFixed(2)}`).join('')}/>)}</g>
  </svg></>;
}

export default function Home() {
  const [models,setModels]=useState<[Model?,Model?]>([...demo]), [visible,setVisible]=useState<[boolean,boolean]>([true,true]);
  const [busy,setBusy]=useState<number|null>(null), [error,setError]=useState(''), [mode,setMode]=useState(modes[0].name);
  const [retrying,setRetrying]=useState(false);
  const [axis,setAxis]=useState<Axis>('y'), [position,setPosition]=useState(50), [tol,setTol]=useState('0.5');
  const [measuring,setMeasuring]=useState(false), [picked,setPicked]=useState<{point:Vector3; deviation:number|null}[]>([]);
  const [probe,setProbe]=useState<{point:Vector3; deviation:number}|null>(null);
  const [command,setCommand]=useState({action:'iso',id:0});
  const inputs=useRef<(HTMLInputElement|null)[]>([]);
  const isDemo=models[0]?.demo && models[1]?.demo;
  const data=useMemo(()=>deviations(...models),[models]);
  const scale=Number(tol)>0&&Number.isFinite(Number(tol))?Math.max(.1,Math.round(Number(tol)*10)/10):.5;
  const points=useMemo(()=>picked.map(p=>p.point),[picked]);
  const probing=mode===modes[0].name&&!!data&&visible[1]&&!measuring;
  const within=(value:number)=>Math.abs(value)<=scale*(1+1e-7);
  function clearPoints(){setPicked([]);setProbe(null);}
  function pick(point:Vector3,model:number){
    const d=model===1?data?.at(point):undefined;
    const deviation=d!==undefined&&Number.isFinite(d)?d:null;
    if(measuring)setPicked(p=>p.length===1?[p[0],{point,deviation}]:[{point,deviation}]);
    else if(probing&&deviation!==null)setProbe({point,deviation});
  }
  const stats=useMemo(()=>{
    if(!data)return null;
    let pass=0; for(const d of data.values) if(Math.abs(d)<=scale*(1+1e-7)) pass++;
    return {pass,percent:pass/data.values.length*100,fail:data.values.length-pass};
  },[data,scale]);
  const [lo,hi]=useMemo(()=>{
    const boxes=models.flatMap(m=>m?.geometry.boundingBox?[m.geometry.boundingBox]:[]);
    return boxes.length?[Math.min(...boxes.map(b=>b.min[axis])),Math.max(...boxes.map(b=>b.max[axis]))]:[0,0];
  },[models,axis]);
  const plane=lo+(hi-lo)*position/100;
  const cuts=useMemo<[Segment[],Segment[]]>(()=>[section(models[0],axis,plane),section(models[1],axis,plane)],[models,axis,plane]);
  const distance=points.length===2?points[0].distanceTo(points[1]):null;
  const run=(action:string)=>setCommand(c=>({action,id:c.id+1}));
  async function load(i:number,file?:File) {
    if(!file||busy!==null)return;
    setBusy(i);setError('');setRetrying(false);
    try {
      const model=await importModel(file,()=>setRetrying(true));
      setModels(prev=>{const next:[Model?,Model?]=[prev[0]?.demo?undefined:prev[0],prev[1]?.demo?undefined:prev[1]];next[i]=model;return next;});
      setVisible([true,true]);clearPoints();setPosition(50);
    } catch(e){setError((e as Error).message);} finally {setBusy(null);setRetrying(false);}
  }
  function reset() { setModels([...demo]);setVisible([true,true]);setMode(modes[0].name);setAxis('y');setPosition(50);setTol('0.5');setMeasuring(false);clearPoints();setError(''); }
  function download() {
    if(!data||!stats)return;
    const quoted=(s:string)=>`"${(/^[=+@\-\t\r\n]/.test(s)?"'":'')+s.replaceAll('"','""')}"`;
    const rows=[['기준 모델',quoted(models[0]!.name)],['비교 모델',quoted(models[1]!.name)],['데이터',isDemo?'예제':'사용자 모델'],['계산 방식','비교 정점 → 기준 메시 최단거리 (기준 법선 부호)'],['허용 공차 (mm)',scale],['최대 부호 거리 (mm)',fmt(data.max)],['최소 부호 거리 (mm)',fmt(data.min)],['RMS (mm)',fmt(data.rms)],['공차 내 정점 (%)',fmt(stats.percent,2)],['평가 정점 수',data.values.length],['공차 초과 정점 수',stats.fail],['두 점 거리 (mm)',distance===null?'':fmt(distance)]];
    models.forEach((model,i)=>{if(model?.deflection!==undefined)rows.push([`${i===0?'기준':'비교'} 모델 메시 변환 설정 (mm)`,model.deflection]);});
    rows.push(['축별 편차 계산','비교 정점 좌표 − 기준 표면 최근접점 좌표']);
    for(const axis of axes){
      const {min,max}=data.byAxis[axis], label=axis.toUpperCase();
      rows.push([`${label}축 최대 편차 (mm)`,fmt(max)],[`${label}축 최소 편차 (mm)`,fmt(min)]);
    }
    const url=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
    const link=document.createElement('a');link.href=url;link.download='formgauge-analysis.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <main className="fg-app">
    <a className="fg-skip" href="#fg-workspace">3D 형상 비교로 건너뛰기</a>
    <header className="fg-header"><div className="fg-brand"><div className="fg-logo"><Box size={22} strokeWidth={1.7}/></div><span>FormGauge<span className="fg-brand-dot">.</span><small>3D CAD 워크벤치</small></span></div><div className="fg-head-right"><span className="fg-private"><LockKeyhole size={14}/> 로컬 파일 분석</span><button type="button" className="fg-export" onClick={download} disabled={!data}><Download size={16}/> <span>결과 내보내기</span></button></div></header>
    <div className="fg-shell">
      <aside className="fg-sidebar">
        <div className="fg-side-caption"><Layers3 size={17}/> 작업 공간</div>
        <div className="fg-side-title"><h2>모델 관리</h2><span>{models.filter(Boolean).length} / 2</span></div>
        {([0,1] as const).map(i=><div className="fg-model" key={i}>
          <div className="fg-model-heading"><span className={`fg-model-chip m${i}`}>{i?'B':'A'}</span><b>{i?'비교 모델':'기준 모델'}</b><button type="button" className="fg-eye" aria-label={`${i?'비교':'기준'} 모델 표시`} aria-pressed={visible[i]} disabled={!models[i]} onClick={()=>{setVisible(v=>i?[v[0],!v[1]]:[!v[0],v[1]]);clearPoints();}}>{visible[i]?<Eye size={16}/>:<EyeOff size={16}/>}</button></div>
          <div className="fg-file" title={models[i]?.name}><FileBox size={14}/><span>{models[i]?.name??'선택된 파일 없음'}</span></div>
          {(models[i]?.deflection??0)>.025&&<p className="fg-side-note">큰 모델에 맞춰 표면 세밀도를 낮췄어요. 메시 변환 설정: {models[i]!.deflection} mm. 미세 공차 판정에는 사용하지 마세요.</p>}
          <input ref={node=>{inputs.current[i]=node;}} type="file" accept=".igs,.iges" hidden onChange={e=>{void load(i,e.currentTarget.files?.[0]);e.currentTarget.value='';}}/>
          <button type="button" className="fg-upload" disabled={busy!==null} onClick={()=>inputs.current[i]?.click()} aria-label={`${i?'비교':'기준'} IGES 파일 선택`}><Upload size={14}/>{busy===i?'표면 변환 중…':models[i]?'IGES 파일 교체':'IGES 파일 선택'}</button>
        </div>)}
        {busy!==null&&<p className="fg-side-note" role="status">{retrying?'모델이 복잡해 표면 세밀도를 낮춰 다시 변환하고 있어요.':'IGES 표면을 불러오고 있어요.'}</p>}
        {error&&<p className="fg-error" role="alert">{error}</p>}
        <div className="fg-input-note"><span>지원 형식 <b>.igs / .iges</b></span><span>파일당 최대 <b>{maxIgesMB} MB</b></span></div>
        <button type="button" className="fg-sample" disabled={busy!==null} onClick={reset}><RotateCcw size={15}/> 예제 모델 불러오기</button>
        <div className="fg-side-bottom"><span><Crosshair size={16}/> 원본 좌표계</span><small>같은 원점과 방향으로 내보낸 파일을 사용해 주세요.</small></div>
      </aside>
      <div className="fg-workspace" id="fg-workspace" tabIndex={-1}>
        <div className="fg-titlebar"><div><div className="fg-context">프레스 금형 <span>/</span> 판넬 검사</div><h1>3D 형상 비교</h1><p>두 CAD 모델의 표면 편차와 단면을 검사하세요.</p></div><span className="fg-data-badge"><i/>{isDemo?'예제 데이터':data?'사용자 모델':'모델 선택 대기'}</span></div>
        <div className="fg-workgrid">
          <div className="fg-maincol">
            <section className="fg-card" aria-label="3D 뷰어">
              <div className="fg-viewbar"><div className="fg-tabs" aria-label="표시 방식">{modes.map(({name,icon:Icon})=><button key={name} type="button" aria-pressed={mode===name} onClick={()=>{setMode(name);clearPoints();}}><Icon size={16}/><span>{name}</span></button>)}</div><button type="button" className="fg-icon fg-fit" title="화면에 맞추기" aria-label="화면에 맞추기" onClick={()=>run('iso')}><Focus size={17}/></button></div>
              <div className="fg-stage">
                <CadView base={models[0]} cmp={models[1]} visible={visible} mode={mode} values={data?.values} scale={scale} axis={axis} plane={plane} cuts={cuts} measuring={measuring} probing={probing} probe={probe?.point} points={points} command={command} onPick={pick}/>
                <span className="fg-scene-tag"><i/>{mode==='편차 맵'&&data?'표면 편차':mode==='단면 보기'?`${axis.toUpperCase()}축 단면`:'CAD 모델'}</span>
                <label className="fg-view-select"><Box size={15}/><select aria-label="카메라 방향" value={['iso','top','front'].includes(command.action)?command.action:'default'} onChange={e=>run(e.target.value)}><option value="default" hidden>뷰 방향</option><option value="iso">등각 보기</option><option value="top">상면 보기</option><option value="front">정면 보기</option></select><ChevronDown size={13}/></label>
                <div className="fg-view-controls"><button type="button" className="fg-icon" aria-label="확대" title="확대" onClick={()=>run('in')}><Plus size={17}/></button><button type="button" className="fg-icon" aria-label="축소" title="축소" onClick={()=>run('out')}><Minus size={17}/></button></div>
                {measuring?<span className="fg-pick-info" role="status">{points.length===1?'두 번째 점을 선택하세요.':points.length===2?`${fmt(distance!)} mm · 클릭해서 다시 측정`:'표면에서 첫 번째 점을 선택하세요.'}</span>:probing&&<span className="fg-pick-info" role="status">{probe?<><strong>{sign(probe.deviation)} mm</strong> · {within(probe.deviation)?'공차 이내':'공차 초과'}</>:'표면을 클릭해 지점 편차를 확인하세요.'}</span>}
              </div>
              <div className="fg-viewfoot"><span><Mouse size={14}/> 드래그 회전 <b>·</b> 우클릭 이동 <b>·</b> 휠 확대/축소</span><span className="fg-unit">단위 <b>mm</b></span></div>
            </section>
            <section className="fg-card fg-profile"><div className="fg-card-head"><h2><ScanLine size={18}/> 단면 프로파일</h2><span className="fg-section-pill">{axis.toUpperCase()} = {fmt(plane,2)} mm</span></div><div className="fg-chart-meta"><span><i/> 기준 모델</span><span><i/> 비교 모델</span><small>축별 눈금 · mm</small></div><Profile key={axis} cuts={cuts} axis={axis}/></section>
          </div>
          <aside className="fg-inspector" aria-label="검사 도구">
            <section className="fg-card fg-analysis">
              <div className="fg-card-head"><h2><Activity size={18}/> 편차 분석</h2><span className="fg-soft-tag">메시 기반</span></div>
              <div className="fg-analysis-body"><div className="fg-label">부호 거리 <small>mm</small></div><div className="fg-gradient" style={{background:`linear-gradient(90deg,${palette.join(',')})`}}/><div className="fg-range-labels"><span>−{fmt(scale,2)}</span><span>0</span><span>+{fmt(scale,2)}</span></div>
              <div className="fg-stats"><div><span>최대 편차</span><b className="fg-pos">{data?sign(data.max):'—'} <small>mm</small></b></div><div><span>최소 편차</span><b className="fg-neg">{data?sign(data.min):'—'} <small>mm</small></b></div><div><span>RMS 편차</span><b>{data?fmt(data.rms):'—'} <small>mm</small></b></div></div>
              <table className="fg-axis-stats" aria-describedby="fg-axis-help"><caption>축별 편차 <small>mm</small></caption><thead><tr><th scope="col">축</th><th scope="col">최대</th><th scope="col">최소</th></tr></thead><tbody>{axes.map(axis=><tr key={axis}><th scope="row">{axis.toUpperCase()}</th><td>{data?sign(data.byAxis[axis].max):'—'}</td><td>{data?sign(data.byAxis[axis].min):'—'}</td></tr>)}</tbody></table>
              <p id="fg-axis-help" className="fg-axis-help">비교 정점 좌표에서 기준 표면의 최근접점 좌표를 뺀 값이에요.</p>
              <label className="fg-tol-label" htmlFor="fg-tol">허용 공차 <small>0.1 mm 단위</small></label><div className="fg-tol-row"><button type="button" className="fg-icon" aria-label="허용 공차 0.1 mm 줄이기" disabled={scale<=.1} onClick={()=>setTol(fmt(scale-.1,1))}><Minus size={15}/></button><div className="fg-tol"><span>±</span><input id="fg-tol" type="number" min="0.1" step="0.1" value={tol} onChange={e=>setTol(e.target.value)} aria-describedby="fg-tol-help" onBlur={()=>setTol(fmt(scale,1))}/><span>mm</span></div><button type="button" className="fg-icon" aria-label="허용 공차 0.1 mm 늘리기" onClick={()=>setTol(fmt(scale+.1,1))}><Plus size={15}/></button></div>
              <div className="fg-pass"><span>공차 내 정점</span><strong>{stats?`${fmt(stats.percent,1)}%`:'—'}</strong></div><div className="fg-progress"><i style={{width:`${stats?.percent??0}%`}}/></div><p id="fg-tol-help" className="fg-hint">비교 모델의 정점 표본 기준이며, 면적 비율은 아니에요.</p></div>
            </section>
            <section className="fg-card fg-section"><div className="fg-card-head"><h2><ScanLine size={18}/> 절단면 설정</h2></div><div className="fg-inside"><div className="fg-label">절단면의 법선 축</div><div className="fg-axes">{axes.map(a=><button key={a} type="button" aria-label={`${a.toUpperCase()}축 절단면`} aria-pressed={axis===a} onClick={()=>{setAxis(a);setPosition(50);}}>{a.toUpperCase()}</button>)}</div><label className="fg-label" htmlFor="fg-plane">절단 위치 <strong>{fmt(plane,2)} mm</strong></label><input id="fg-plane" type="range" min="0" max="100" step="0.1" value={position} aria-valuetext={`${fmt(plane,2)} mm`} disabled={lo===hi} onChange={e=>setPosition(Number(e.target.value))}/><div className="fg-range-labels"><span>{fmt(lo,1)}</span><span>{fmt(hi,1)}</span></div></div></section>
            <section className="fg-card"><div className="fg-card-head"><h2><Ruler size={18}/> 치수 측정</h2>{(points.length>0||probe)&&<button className="fg-icon" type="button" title="측정점 지우기" aria-label="측정점 지우기" onClick={clearPoints}><X size={16}/></button>}</div><div className="fg-inside"><button type="button" className="fg-measure" aria-pressed={measuring} onClick={()=>{setMeasuring(m=>!m);if(!measuring)clearPoints();}}><Crosshair size={16}/>{measuring?'측정 모드 종료':'두 점 거리 측정'}</button>{distance!==null?<div className="fg-distance"><strong>{fmt(distance)} mm</strong><small>{axes.map(a=>`Δ${a.toUpperCase()} ${sign(points[1][a]-points[0][a])}`).join(' / ')}</small></div>:<p className="fg-hint">3D 표면의 두 점 사이 직선 거리를 측정해요.</p>}{picked.length>0&&<div className="fg-point-list" aria-live="polite">{picked.map(({deviation},i)=><div key={i}><span>점 {i+1} 편차</span><strong>{deviation===null?'비교 표면에서 선택':`${sign(deviation)} mm`}</strong></div>)}</div>}</div></section>
            <p className="fg-method">표시값은 삼각형 메시 근사치예요. 편차 부호는 기준 표면 법선 방향을 따르며, 정밀 검사 성적서 용도로는 별도 검증이 필요해요.</p>
          </aside>
        </div>
      </div>
    </div>
  </main>;
}
