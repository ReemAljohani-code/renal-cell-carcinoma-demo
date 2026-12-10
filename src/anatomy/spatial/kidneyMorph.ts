import {renalCentimeters} from '../../renalSize';
import type {SpatialSpecimen, SpatialFinding, SpecimenPart, Point3} from './types';
type Model={specimen:SpatialSpecimen;finding:SpatialFinding};
export const kidneySizes=[30,55,85,110] as const;

/** Blend matching authored renal specimens, including their intact capsule/rim.
 * Non-indexed triangles preserve the exported vertex colors and split normals.
 * Cached source geometry is never modified or returned to the disposing viewer.
 */
export function morphKidney(models:Model[], size:number):Model {
  let upper=kidneySizes.findIndex(s=>s>=size);
  if(upper<0)upper=3;
  const lower=Math.max(0,upper-1), a=models[lower],b=models[upper];
  const mix=upper===lower?0:(size-kidneySizes[lower])/(kidneySizes[upper]-kidneySizes[lower]);
  function blend(parts:SpecimenPart[], others:SpecimenPart[]) {
    const byId=new Map(others.map(p=>[p.id,p]));
    return parts.map(part=>{
      const other=byId.get(part.id);
      if(!other)throw new Error(`Missing renal morph part: ${part.id}`);
      // The collecting system is remeshed in Blender at the large presets.
      // Translate its canonical open walls rather than blending unrelated triangles.
      if(/^(calyx-|renal-pelvis)/.test(part.id)) {
        const canonical=models[0].specimen.parts.find(p=>p.id===part.id)!;
        const shift=-.25*Math.max(0,Math.min(1,(size-55)/30));
        return {...canonical,geometry:canonical.geometry.clone().translate(shift,0,0),labelPoint:canonical.labelPoint&&[canonical.labelPoint[0]+shift,canonical.labelPoint[1],canonical.labelPoint[2]] as Point3};
      }
      const geometry=part.geometry.clone();
      const small=size<30&&part.id.startsWith('renal-primary');
      const transform=(p:Point3):Point3=>small
        ?[.84+(p[0]-.84)*size/30,.65+(p[1]-.65)*size/30,p[2]>0?p[2]:p[2]*size/30]
        :p;
      for(const key of ['position','color','normal']) {
        const attr=geometry.getAttribute(key),target=other.geometry.getAttribute(key);
        if(!attr||!target)continue;
        if(attr.count!==target.count)throw new Error(`Incompatible renal morph: ${part.id} ${key}`);
        for(let i=0;i<attr.count;i++){
          const point:Point3=[attr.getX(i)+(target.getX(i)-attr.getX(i))*mix,attr.getY(i)+(target.getY(i)-attr.getY(i))*mix,attr.getZ(i)+(target.getZ(i)-attr.getZ(i))*mix];
          attr.setXYZ(i,...(key==='position'?transform(point):point));
        }
      }
      geometry.normalizeNormals();
      const anchor=part.labelPoint;
      const labelPoint=anchor&&transform(anchor.map((v,i)=>v+((other.labelPoint?.[i]??v)-v)*mix) as Point3);
      return {...part,geometry,labelPoint,label:part.kind==='tumor'?`${renalCentimeters(size)} cm kidney-confined tumor`:part.label};
    });
  }
  return {specimen:{...a.specimen,parts:blend(a.specimen.parts,b.specimen.parts)},finding:{...a.finding,parts:blend(a.finding.parts,b.finding.parts)}};
}
