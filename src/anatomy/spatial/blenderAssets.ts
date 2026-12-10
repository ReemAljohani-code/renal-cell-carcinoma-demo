import { Mesh, MeshStandardMaterial } from 'three';
import type { Object3D } from 'three';
import type { ProtocolProfile, ReferenceStage } from '../../registry/profiles';
import type { SpatialFinding } from './types';
import type { Point3, SpatialSpecimen, SpecimenPart } from './types';
import {morphKidney} from './kidneyMorph';
import {wallLesionTransform, solidLesionTransform} from './blenderDeformation';

interface BlenderAsset {
  url: string;
  title: string;
  mmPerUnit: number;
  view: Point3;
  focus: Point3;
}
const kidney: BlenderAsset = {url:import.meta.env.BASE_URL+'models/kidney.glb',title:'Kidney · renal section and vascular relationships',mmPerUnit:30,view:[.55,.65,11],focus:[-.15,.28,0]};
export const blenderAssets: Record<string, BlenderAsset> = {'renal-cell-carcinoma':kidney};
function matches(value: unknown, selected: string) {
  return !value || String(value).split(',').map(s=>s.trim()).includes(selected);
}
function point(value:unknown):Point3|undefined {
  return Array.isArray(value)&&value.length===3&&value.every(Number.isFinite)?value as Point3:undefined;
}
/** Blender extras bind each exported mesh to its anatomical role and example.
 * Clone geometry before applying world transforms; cached GLBs stay immutable.
 */
function readAuthoredSpecimen(scene:Object3D,profile:ProtocolProfile,stage:ReferenceStage,section:boolean):{specimen:SpatialSpecimen;finding:SpatialFinding} {
  const asset=blenderAssets[profile.id],parts:SpecimenPart[]=[],lesions:SpecimenPart[]=[];
  const ids=new Map<string,number>();
  scene.updateMatrixWorld(true);
  scene.traverse(object=>{
    if(!(object instanceof Mesh))return;
    let owner:Object3D|null=object;
    while(owner&&!owner.userData.sp_role)owner=owner.parent;
    if(!owner)return;
    const meta=owner.userData;
    if(!matches(meta.sp_profiles,profile.id)||!matches(meta.sp_stages,stage.code)||!matches(meta.sp_mode,section?'section':'whole'))return;
    const source=Array.isArray(object.material)?object.material[0]:object.material;
    if(!(source instanceof MeshStandardMaterial))throw new Error(`Unsupported material on ${object.name}`);
    const detailedSurface=['anus-carcinoma','perihilar-cholangiocarcinoma','intrahepatic-cholangiocarcinoma','hepatocellular-carcinoma','vaginal-carcinoma','lung'].includes(profile.id);
    const materialName=source.name.toLowerCase();
    const authoredSurface=['organ','mucosa','muscle','longitudinal','fat','tumor','vessel'].includes(meta.sp_surface)?meta.sp_surface as SpecimenPart['surface']:undefined;
    const surface:SpecimenPart['surface']=!detailedSurface?undefined:authoredSurface??(
      meta.sp_role==='finding'?'tumor':/fat/.test(materialName)?'fat':
      /longitudinal/.test(materialName)?'longitudinal':/muscle/.test(materialName)?'muscle':
      /artery|vein|vessel/.test(materialName)?'vessel':/mucosa|bowel|duct|bladder/.test(materialName)?'mucosa':'organ');
    const geometry=object.geometry.clone().applyMatrix4(object.matrixWorld);
    const deform=wallLesionTransform(meta,stage.sizeMm)??solidLesionTransform(meta,stage.sizeMm);
    if(deform){
      const positions=geometry.attributes.position;
      for(let i=0;i<positions.count;i++)positions.setXYZ(i,...deform([positions.getX(i),positions.getY(i),positions.getZ(i)]));
      geometry.computeVertexNormals();
    }
    const anchor=point(meta.sp_label_point);
    // glTF can split one Blender object into multiple material primitives.
    const baseId=String(meta.sp_id??owner.name),primitive=ids.get(baseId)??0;
    ids.set(baseId,primitive+1);
    const nerveExample=profile.id==='retinoblastoma'&&['pT2a','pT3b'].includes(stage.code);
    const nerveLandmark=nerveExample&&/^(lamina-cribrosa|nerve-resection)/.test(baseId);
    const nerveFinding=nerveExample&&meta.sp_role==='finding'&&/nerve/i.test(String(meta.sp_label));
    const part:SpecimenPart={
      id:primitive?`${baseId}:${primitive}`:baseId,
      label:String(meta.sp_size_group==='hcc-solitary'?'Solitary {size} mm tumor · no vascular invasion':meta.sp_label??object.name)
        .replace('{size}',String(stage.sizeMm??''))
        .replace('Retinal tumor · cream and calcified tissue','Retinal tumor')
        .replace('Retrolaminar tumor · resection margin spared','Retrolaminar invasion'),geometry,
      color:'#'+source.color.getHexString(),material:source,surface,opacity:source.opacity,
      labelPoint:anchor&&deform?deform(anchor):anchor,outer:meta.sp_outer===true,
      labelPriority:nerveFinding?60:nerveLandmark?50:Number.isFinite(meta.sp_label_priority)?meta.sp_label_priority:meta.sp_role==='finding'?20:0,
      kind:meta.sp_role==='finding'?'tumor':meta.sp_kind==='bone'?'bone':meta.sp_kind==='vessel'?'vessel':'organ',
    };
    (meta.sp_role==='finding'?lesions:parts).push(part);
  });
  if(!parts.length)throw new Error(`No Blender anatomy for ${profile.id}`);
  if(!lesions.length)throw new Error(`No Blender finding for ${profile.id} ${stage.code}`);
  return {specimen:{title:asset.title,mmPerUnit:asset.mmPerUnit,focus:asset.focus,view:asset.view,parts},finding:{parts:lesions,reveal:false,title:stage.structure,supported:true}};
}

const kidneyCache=new WeakMap<Object3D,Map<boolean,ReturnType<typeof readAuthoredSpecimen>[]>>();
export function readBlenderSpecimen(scene:Object3D,profile:ProtocolProfile,stage:ReferenceStage,section:boolean) {
  if(profile.id!=='renal-cell-carcinoma'||!stage.sizeMm||!/^pT[12][ab]$/.test(stage.code))return readAuthoredSpecimen(scene,profile,stage,section);
  let modes=kidneyCache.get(scene);
  if(!modes){modes=new Map();kidneyCache.set(scene,modes);}
  let models=modes.get(section);
  if(!models){
    models=profile.stages.slice(0,4).map(preset=>{
      const model=readAuthoredSpecimen(scene,profile,preset,section);
      for(const part of [...model.specimen.parts,...model.finding.parts]){
        if(part.geometry.index){const indexed=part.geometry;part.geometry=indexed.toNonIndexed();indexed.dispose();}
      }
      return model;
    });
    modes.set(section,models);
  }
  return morphKidney(models,Math.max(1,Math.min(110,stage.sizeMm)));
}
