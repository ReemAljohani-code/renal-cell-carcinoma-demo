import { Component, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ComponentRef, ReactNode } from 'react';
import type {ThreeEvent} from '@react-three/fiber';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, useGLTF } from '@react-three/drei';
import { Box3, Color, Euler, Matrix4, MeshPhysicalMaterial, Quaternion, Vector3 } from 'three';
import { Layers3, Rotate3D } from 'lucide-react';
import type { ProtocolProfile, ReferenceStage } from '../registry/profiles';
import type { Point3, SpatialSpecimen, SpecimenPart } from '../anatomy/spatial/types';
import type { SpatialFinding } from '../anatomy/spatial/types';
import { blenderAssets, readBlenderSpecimen } from '../anatomy/spatial/blenderAssets';
import { addTissueSurface, addSpecimenSurface } from './tissueMaterial';
import {renalCentimeters} from '../renalSize';
import './SpatialAnatomy.css';

type Props={profile:ProtocolProfile;stage:ReferenceStage;labels:boolean;normal:boolean;resetKey:number;onStageChange?:(i:number)=>void;onSizeChange?:(size:number)=>void;sizeMax?:number};
type TumorDrag={onPointerDown:(e:ThreeEvent<PointerEvent>)=>void;onPointerMove:(e:ThreeEvent<PointerEvent>)=>void;onPointerUp:(e:ThreeEvent<PointerEvent>)=>void};
const renalBounds=new Box3(new Vector3(-2.6,-2.5,-1.2),new Vector3(3,3.2,1.2));
type Label={id:string;text:string;x:number;y:number;lx:number;ly:number;right:boolean};
const analDetailBounds=new Box3(new Vector3(-.8,-1.18,-.65),new Vector3(.8,3.25,1.6));
const analDetailView:Point3=[12,1.2,4.5];
const hilarDetailBounds=new Box3(new Vector3(-1.45,-1.65,-.4),new Vector3(1.15,.7,.65));
const hilarDetailView:Point3=[1.8,-4.5,11];
const analDetailContext=/fat|levator|puborectalis|artery|verge|rectal-fold/;
function wrapSpatialLabel(text:string){const lines:string[]=[];let row='';for(const word of text.split(' ')){if((row+' '+word).trim().length>29&&row){lines.push(row);row=word;}else row+=(row?' ':'')+word;}if(row)lines.push(row);return lines;}
function specimenBounds(specimen:SpatialSpecimen) {
 const box=new Box3();
 for(const p of specimen.parts){p.geometry.computeBoundingBox();const m=new Matrix4().compose(new Vector3(...(p.position??[0,0,0])),new Quaternion().setFromEuler(new Euler(...(p.rotation??[0,0,0]))),new Vector3(1,1,1));box.union(p.geometry.boundingBox!.clone().applyMatrix4(m));}
 return box;
}
function TissuePart({part,transparent,reveal=false,muted=false,hidden,selected,onSelect,tumorDrag}:{part:SpecimenPart;transparent:boolean;reveal?:boolean;muted?:boolean;hidden:boolean;selected:boolean;onSelect:()=>void;tumorDrag?:TumorDrag}) {
 const {gl}=useThree();
 const material=useMemo(()=> {
  if(part.material){const m=part.material.clone();return part.surface&&!m.normalMap?addSpecimenSurface(m,part.surface):m;}
  const m=new MeshPhysicalMaterial({color:part.geometry.hasAttribute('color')?'#ffffff':part.color,vertexColors:part.geometry.hasAttribute('color'),roughness:part.kind==='bone'?.75:.54,clearcoat:part.kind==='vessel'?.25:.12,clearcoatRoughness:.5});
  return addTissueSurface(m,part.kind==='bone'?'organ':part.kind??'organ');
 },[part]);
 useEffect(()=>()=>material.dispose(),[material]);
 useEffect(()=>{material.opacity=(transparent&&part.outer)||reveal||muted?Math.min(part.opacity??1,muted?.035:.2):(part.opacity??1);material.transparent=material.opacity<1;material.depthWrite=material.opacity>.95;material.emissive=new Color(selected?'#263d58':'#000000');material.emissiveIntensity=selected?.32:0;material.needsUpdate=true;},[material,part,transparent,reveal,muted,selected]);
 return <mesh name={part.label} visible={!hidden} castShadow={!transparent&&!reveal&&!muted&&(part.opacity??1)>.95} receiveShadow geometry={part.geometry} material={material} position={part.position} rotation={part.rotation} {...tumorDrag} onPointerOver={()=>{if(tumorDrag)gl.domElement.style.cursor='ew-resize';}} onPointerOut={()=>{gl.domElement.style.cursor='';}} onClick={e=>{e.stopPropagation();onSelect();}}/>;
}
function CameraFit({specimen,resetKey,view,region,verticalFill=.72}:{specimen:SpatialSpecimen;resetKey:number;view?:Point3;region?:Box3;verticalFill?:number}) {
 const {camera,size}=useThree();
 const bounds=useMemo(()=>region??specimenBounds(specimen),[specimen,region]);
 const framing=JSON.stringify([bounds.min.toArray(),bounds.max.toArray(),view??specimen.view??[2.8,1.2,11]]);
 useLayoutEffect(()=>{
  const [minimum,maximum,directionVector]=JSON.parse(framing) as Point3[];
  const box=new Box3(new Vector3(...minimum),new Vector3(...maximum)),center=box.getCenter(new Vector3());
  const direction=new Vector3(...directionVector).normalize();
  const right=new Vector3().crossVectors(new Vector3(0,1,0),direction).normalize();
  const up=new Vector3().crossVectors(direction,right).normalize();
  const tangent=Math.tan(39*Math.PI/360),aspect=size.width/size.height;
  let distance=0;
  for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){
   const point=new Vector3(x,y,z).sub(center),forward=point.dot(direction);
   distance=Math.max(distance,forward+Math.abs(point.dot(right))/(tangent*aspect*.76),forward+Math.abs(point.dot(up))/(tangent*verticalFill));
  }
  camera.position.copy(center.clone().addScaledVector(direction,distance));camera.lookAt(center);camera.updateProjectionMatrix();
 },[framing,camera,size,resetKey,verticalFill]);
 return null;
}
function ProjectLabels({specimen,hidden,selected,onLabels}:{specimen:SpatialSpecimen;hidden:Set<string>;selected:string|null;onLabels:(labels:Label[])=>void}) {
 const last=useRef('');
 useFrame(({camera,size})=>{
  const names=new Set<string>();const ordered=[...specimen.parts].sort((a,b)=>Number(b.id===selected)-Number(a.id===selected)||(b.labelPriority??0)-(a.labelPriority??0));
  const candidates=ordered.filter(p=>{if(hidden.has(p.id)||!p.labelPoint||names.has(p.label))return false;names.add(p.label);return true;});
  const points=candidates.map(p=>{const v=new Vector3(...p.labelPoint!).project(camera);return {id:p.id,text:p.label,x:(v.x+1)*size.width/2,y:(1-v.y)*size.height/2,lx:0,ly:0,right:v.x>=0};}).filter(p=>p.x>0&&p.x<size.width&&p.y>70&&p.y<size.height-65).slice(0,size.width<520?4:6);
  for(const right of [false,true]){const side=points.filter(p=>p.right===right).sort((a,b)=>a.y-b.y);side.forEach((p,i)=>{p.lx=right?size.width-15:15;p.ly=Math.max(78,Math.min(size.height-128,p.y));if(i&&p.ly<side[i-1].ly+64)p.ly=side[i-1].ly+64;});for(let i=side.length-1;i>=0;i--)side[i].ly=Math.min(side[i].ly,size.height-128-(side.length-1-i)*64);}
  const signature=JSON.stringify(points.map(p=>({...p,x:Math.round(p.x),y:Math.round(p.y)})));if(signature!==last.current){last.current=signature;onLabels(points);}
 });return null;
}
class ModelBoundary extends Component<{children:ReactNode},{failed:boolean}>{state={failed:false};static getDerivedStateFromError(){return{failed:true};}render(){return this.state.failed?<div className="model-error">3D view unavailable. Category criteria remain available in the panel.</div>:this.props.children;}}
export default function SpatialAnatomy(props:Props) {
 return <ModelBoundary><BlenderAnatomy {...props}/></ModelBoundary>;
}
function BlenderAnatomy(props:Props) {
 const {scene}=useGLTF(blenderAssets[props.profile.id].url);
 const [sectionPreference,setSection]=useState(true);
 const fixedSection=props.profile.id==='renal-cell-carcinoma';
 const section=fixedSection||sectionPreference;
 useEffect(()=>setSection(true),[props.resetKey]);
 const {specimen,finding}=useMemo(()=>readBlenderSpecimen(scene,props.profile,props.stage,section),[scene,props.profile,props.stage,section]);
 return <SpatialViewer {...props} specimen={specimen} assetFinding={finding} section={section} onSectionChange={fixedSection?undefined:setSection}/>;
}
function SpatialViewer({profile,stage,labels,normal,resetKey,onStageChange,onSizeChange,sizeMax=80,specimen,assetFinding,section,onSectionChange}:Props&{specimen:SpatialSpecimen;assetFinding:SpatialFinding;section?:boolean;onSectionChange?:(open:boolean)=>void}) {
 const specimenLighting=!!assetFinding||profile.id==='merkel-cell-carcinoma';
 const finding=assetFinding;
 const combined=useMemo(()=>({...specimen,parts:[...finding.parts,...specimen.parts.filter(p=>finding.landmarkIds?.includes(p.id)),...specimen.parts.filter(p=>!finding.landmarkIds?.includes(p.id))]}),[specimen,finding]);
 const drag=useRef<{y:number;x:number;index:number;size:number;type:"size"|"category"}|null>(null);
 const renal=profile.id==='renal-cell-carcinoma';
 const displaySize=(mm:number)=>renal?renalCentimeters(mm):mm;
 const sizeUnit=renal?'cm':'mm';
 const index=profile.stages.findIndex(s=>s.code===stage.code);
 const hasInvasionDetail=profile.id==='anus-carcinoma'&&stage.code==='pT4';
 const hasHilarDetail=profile.id==='perihilar-cholangiocarcinoma';
 const [detailPreference,setDetailPreference]=useState(true);
 const detail=hasInvasionDetail&&section===true&&detailPreference;
 const hilarDetail=hasHilarDetail&&section===true&&detailPreference;
 const focused=detail||hilarDetail;
 const focusBounds=profile.id==='renal-cell-carcinoma'?renalBounds:detail?analDetailBounds:hilarDetail?hilarDetailBounds:undefined;
 useEffect(()=>setDetailPreference(true),[stage.code,resetKey]);
 const [transparencyOverride,setTransparent]=useState<boolean|null>(null),[hidden,setHidden]=useState<Set<string>>(()=>new Set()),[selected,setSelected]=useState<string|null>(null),[labelPoints,setLabelPoints]=useState<Label[]>([]);
 const transparent=transparencyOverride??finding.reveal;
 const controls=useRef<ComponentRef<typeof OrbitControls>>(null);const center=useMemo(()=>(focusBounds??specimenBounds(specimen)).getCenter(new Vector3()),[specimen,focusBounds]);
 const labelSpecimen=useMemo(()=>{
  if(!detail)return combined;
  const tumor=finding.parts[0];
  const route:SpecimenPart[]=[
   {...tumor,id:'detail-primary',label:'1 · Anal primary',labelPoint:[.01,-.10,.19],labelPriority:80},
   {...tumor,id:'detail-extension',label:'2 · Continuous extension',labelPoint:[.01,.59,.51],labelPriority:80},
   {...tumor,id:'detail-invasion',label:'3 · Bladder-wall invasion',labelPoint:[.01,1.25,.70],labelPriority:80},
  ];
  return {...specimen,parts:[...route,...specimen.parts.filter(p=>/^bladder-section|^prostate-section/.test(p.id)).map(p=>({...p,label:p.id.startsWith('bladder')?'Bladder wall':'Prostate',labelPriority:30}))]};
 },[detail,combined,specimen,finding]);
 const project=useCallback((points:Label[])=>setLabelPoints(points),[]);
 useEffect(()=>{setTransparent(null);setHidden(new Set());setSelected(null);},[resetKey]);
 useEffect(()=>{setTransparent(null);setSelected(null);},[stage.code]);
 useEffect(()=>()=>specimen.parts.forEach(p=>p.geometry.dispose()),[specimen]);
 useEffect(()=>()=>finding.parts.forEach(p=>p.geometry.dispose()),[finding]);
 const lastTumorDrag=useRef(0);
 const meshDrag=useRef<{x:number;size:number;pointerId:number;target:HTMLElement}|null>(null);
 const stopTumorDrag=useCallback(()=>{
  const active=meshDrag.current;meshDrag.current=null;if(active)lastTumorDrag.current=performance.now();
  if(active?.target.hasPointerCapture(active.pointerId))active.target.releasePointerCapture(active.pointerId);
  if(controls.current)controls.current.enabled=true;
 },[]);
 useEffect(()=>{
  window.addEventListener('pointerup',stopTumorDrag);
  window.addEventListener('pointercancel',stopTumorDrag);
  window.addEventListener('blur',stopTumorDrag);
  return ()=>{stopTumorDrag();window.removeEventListener('pointerup',stopTumorDrag);window.removeEventListener('pointercancel',stopTumorDrag);window.removeEventListener('blur',stopTumorDrag);};
 },[stopTumorDrag]);
 useEffect(()=>stopTumorDrag(),[resetKey,stopTumorDrag]);
 const tumorDrag: TumorDrag|undefined=renal&&onSizeChange&&stage.sizeMm?{
  onPointerDown:e=>{if(e.button!==0)return;e.stopPropagation();if(controls.current)controls.current.enabled=false;const target=e.target as HTMLElement;target.setPointerCapture(e.pointerId);meshDrag.current={x:e.clientX,size:stage.sizeMm!,pointerId:e.pointerId,target};},
  onPointerMove:e=>{const active=meshDrag.current;if(!active||active.pointerId!==e.pointerId)return;e.stopPropagation();onSizeChange(Math.round(Math.max(1,Math.min(sizeMax,active.size+(e.clientX-active.x)/2))*10)/10);},
  onPointerUp:e=>{if(meshDrag.current){e.stopPropagation();stopTumorDrag();}},
 }:undefined;
 const toggle=(id:string)=>setHidden(prior=>{const next=new Set(prior);if(next.has(id))next.delete(id);else next.add(id);return next;});
 return <div className="spatial-anatomy" data-testid="spatial-anatomy" data-organ={profile.organ} data-asset={assetFinding?'blender':'native'} data-section={section} data-focus={detail?'invasion':hilarDetail?'hilum':'anatomy'}>
  <div className="spatial-view-controls"><span>3D spatial anatomy</span>{onSectionChange&&<button aria-pressed={section} onClick={()=>onSectionChange(!section)}>{section?'Close specimen':'Open specimen'}</button>}<button aria-pressed={transparent} onClick={()=>setTransparent(!transparent)}>Transparent outer structures</button></div>
  {(hasInvasionDetail||hasHilarDetail)&&<div className="spatial-focus-controls" role="group" aria-label={hasHilarDetail?'Hilar viewing focus':'pT4 viewing focus'}><span>{hasHilarDetail?'Explore the bile-duct junction':'Explore the invasion'}</span><div><button aria-pressed={focused} onClick={()=>{onSectionChange?.(true);setDetailPreference(true);}}>{hasHilarDetail?'Hilar detail':'Invasion detail'}</button><button aria-pressed={!focused} onClick={()=>setDetailPreference(false)}>Whole anatomy</button></div></div>}
  <details className="spatial-structures"><summary><Layers3 size={15}/>Structures <small>{specimen.parts.filter(p=>!hidden.has(p.id)).length} / {specimen.parts.length}</small></summary><div>{specimen.parts.map(p=><label key={p.id}><input type="checkbox" aria-label={`Show ${p.label}`} checked={!hidden.has(p.id)} onChange={()=>toggle(p.id)}/>{p.label}</label>)}</div></details>
  <div className="spatial-canvas" role="group" aria-label={`${profile.name} rotatable 3D anatomy`}>
   <ModelBoundary><Canvas frameloop={specimenLighting?'demand':'always'} shadows={specimenLighting} camera={{fov:39,near:.05,far:300}} dpr={[1,1.6]} gl={{antialias:true}} onCreated={({gl})=>gl.setClearColor('#f7f6f2')} onPointerMissed={()=>setSelected(null)}>
    <ambientLight intensity={.5}/><hemisphereLight args={['#fff8ef','#786956',.7]}/><directionalLight position={[-4,8,10]} intensity={2} castShadow={specimenLighting} shadow-mapSize={[1024,1024]} shadow-camera-left={-6} shadow-camera-right={6} shadow-camera-top={6} shadow-camera-bottom={-6} shadow-camera-near={.5} shadow-camera-far={30} shadow-bias={-.00015} shadow-normalBias={.015} shadow-radius={3}/><directionalLight position={[6,1,-4]} intensity={.6}/>
    {specimenLighting&&<directionalLight position={[0,2,12]} intensity={.65}/>}
    {specimen.parts.map(p=><TissuePart key={p.id} part={p} transparent={transparent} muted={detail&&analDetailContext.test(p.id)} reveal={transparencyOverride!==false&&finding.revealIds?.includes(p.id)} hidden={hidden.has(p.id)} selected={selected===p.id} onSelect={()=>{if(performance.now()-lastTumorDrag.current>150)setSelected(p.id);}}/>)}
    {!normal&&finding.parts.map(p=><TissuePart key={p.id} part={p} transparent={false} hidden={false} selected={selected===p.id} onSelect={()=>{if(performance.now()-lastTumorDrag.current>150)setSelected(p.id);}} tumorDrag={tumorDrag}/>)}<CameraFit specimen={specimen} resetKey={resetKey} view={detail?analDetailView:hilarDetail?hilarDetailView:finding.view} region={focusBounds} verticalFill={specimenLighting?.82:.72}/><ProjectLabels specimen={labelSpecimen} hidden={hidden} selected={selected} onLabels={project}/>
    <OrbitControls ref={controls} makeDefault target={center} enablePan={false} minDistance={1.4} maxDistance={100} enableDamping={false}/>
   </Canvas></ModelBoundary>
   <div className="spatial-view-title">{detail?'Invasion detail · opened sagittal view':hilarDetail?'Hilar detail · opened bile ducts and vessels':specimen.title}</div>
   {labels&&<svg className="spatial-labels">{labelPoints.map(p=><g key={p.id}><path d={`M${p.x} ${p.y}L${p.right?p.lx-105:p.lx+105} ${p.ly}H${p.lx}`}/><circle cx={p.x} cy={p.y} r="2"/><text x={p.lx} y={p.ly-7} textAnchor={p.right?'end':'start'}>{wrapSpatialLabel(p.text).map((line,i)=><tspan key={i} x={p.lx} dy={i?15:0}>{line}</tspan>)}</text></g>)}</svg>}
   {finding.supported&&<div className="spatial-finding" data-testid="spatial-finding" data-category={stage.code} data-lesions={finding.parts.length}><b>{stage.code}</b> {detail?'Direct invasion of the bladder wall':finding.title}{profile.id==='uveal-iris'&&['pT1c','pT2c'].includes(stage.code)&&<span> · Secondary glaucoma</span>}</div>}
   {onStageChange&&<div className="spatial-direct-controls">
    {onSizeChange&&stage.sizeMm&&<button role="slider" aria-label="Drag tumor size" aria-valuemin={displaySize(1)} aria-valuemax={displaySize(sizeMax)} aria-valuenow={displaySize(stage.sizeMm)} aria-valuetext={`${displaySize(stage.sizeMm)} ${sizeUnit}`} aria-orientation="horizontal" onPointerDown={e=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);drag.current={type:'size',x:e.clientX,y:e.clientY,index,size:stage.sizeMm!};}} onPointerMove={e=>{if(drag.current?.type==='size')onSizeChange(Math.round(Math.max(1,Math.min(sizeMax,drag.current.size+(e.clientX-drag.current.x)/2))*10)/10);}} onPointerUp={()=>{drag.current=null;}} onPointerCancel={()=>{drag.current=null;}} onKeyDown={e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();onSizeChange(e.key==='Home'?1:e.key==='End'?sizeMax:Math.max(1,Math.min(sizeMax,stage.sizeMm!+(e.key==='ArrowRight'?1:-1))));}}}>↔ {displaySize(stage.sizeMm)} {sizeUnit}</button>}
    <button role="slider" aria-label="3D category scenario" aria-valuemin={0} aria-valuemax={profile.stages.length-1} aria-valuenow={index} aria-valuetext={stage.code+': '+stage.structure} aria-orientation="vertical" onPointerDown={e=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);drag.current={type:'category',x:e.clientX,y:e.clientY,index,size:0};}} onPointerMove={e=>{if(drag.current?.type==='category')onStageChange(Math.max(0,Math.min(profile.stages.length-1,drag.current.index+Math.round((e.clientY-drag.current.y)/35))));}} onPointerUp={()=>{drag.current=null;}} onPointerCancel={()=>{drag.current=null;}} onKeyDown={e=>{if(['ArrowUp','ArrowDown','Home','End'].includes(e.key)){e.preventDefault();onStageChange(e.key==='Home'?0:e.key==='End'?profile.stages.length-1:Math.max(0,Math.min(profile.stages.length-1,index+(e.key==='ArrowDown'?1:-1))));}}}>↕ {stage.code}</button>
   </div>}
   <div className="spatial-instructions"><Rotate3D size={17}/><span>{tumorDrag?'Drag tumor ↔ to resize · Drag kidney to rotate · Scroll to zoom':'Drag to rotate · Scroll or pinch to zoom · Select a structure'}</span></div>
  </div>
  {detail&&<div className="spatial-invasion-key"><b>Follow the pale tumor through the opened tissues.</b><span>1 · Anal primary <i>→</i> 2 · Continuous extension <i>→</i> 3 · Bladder-wall invasion</span><small>Sphincter involvement alone does not establish pT4.</small></div>}
  <div className="spatial-caption"><strong>{selected?combined.parts.find(p=>p.id===selected)?.label:stage.sizeMm&&!normal&&specimen.focus?`${displaySize(stage.sizeMm)} ${sizeUnit} size example`:'Anatomical orientation'}</strong><p>{finding.supported?stage.summary:specimen.note}</p>{assetFinding&&<small>{section?'Opened teaching specimen · cut surfaces expose the tumor and tissue boundaries.':'Whole specimen · open it to inspect the internal tumor.'}</small>}{!normal&&!finding.supported&&<small>{stage.sizeMm&&specimen.focus?'The size example changes independently of the organ.':specimen.focus?'The marker identifies an illustrative site.':'This view provides spatial orientation.'} Category criteria are shown in the panel; appearance and overlap do not establish invasion.</small>}</div>
 </div>;
}
