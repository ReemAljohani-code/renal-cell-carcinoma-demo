import type {Point3} from './types';

/** A solid lesion grows inside a fixed organ. A section's cut-face vertices
 * remain on the same dissection plane as the host tissue. */
export function solidLesionTransform(meta:Record<string,unknown>,sizeMm?:number):((point:Point3)=>Point3)|undefined {
  if(meta.sp_base_size_mm===undefined)return;
  const reference=Number(meta.sp_base_size_mm),origin=meta.sp_size_origin as Point3;
  const plane=meta.sp_section_z;
  if(!sizeMm||!Number.isFinite(sizeMm)||sizeMm<=0||!Number.isFinite(reference)||reference<=0
    ||!Array.isArray(origin)||origin.length!==3||!origin.every(Number.isFinite))
    throw new Error('Invalid Blender solid-lesion calibration');
  const factor=sizeMm/reference;
  return ([x,y,z])=>[
    origin[0]+(x-origin[0])*factor,
    origin[1]+(y-origin[1])*factor,
    typeof plane==='number'&&Math.abs(z-plane)<.0001?plane:origin[2]+(z-origin[2])*factor,
  ];
}

/** Resize a Blender-authored wall lesion along its anatomical attachment path.
 * Path rows are [superior Y, wall X, wall Z], in exported world coordinates.
 */
export function wallLesionTransform(meta:Record<string,unknown>,sizeMm?:number):((point:Point3)=>Point3)|undefined {
  if(meta.sp_size_reference_mm===undefined)return;
  const reference=Number(meta.sp_size_reference_mm),pivot=meta.sp_size_pivot as Point3;
  const raw=meta.sp_size_wall_path;
  if(!sizeMm||sizeMm<=0||!Number.isFinite(sizeMm)||reference<=0||!Number.isFinite(reference)
    ||!Array.isArray(pivot)||pivot.length!==3||!pivot.every(Number.isFinite)
    ||!Array.isArray(raw)||raw.length<2||raw.some(p=>!Array.isArray(p)||p.length!==3||!p.every(Number.isFinite)))
    throw new Error('Invalid Blender wall-lesion calibration');
  const path=(raw as Point3[]).map(p=>[...p] as Point3).sort((a,b)=>a[0]-b[0]);
  function wall(y:number):Point3 {
    if(y<=path[0][0])return path[0];
    for(let i=1;i<path.length;i++)if(y<=path[i][0]){
      const a=path[i-1],b=path[i],t=(y-a[0])/(b[0]-a[0]);
      return [y,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
    }
    return path[path.length-1];
  }
  const factor=sizeMm/reference;
  // Small specimens shrink in every dimension; larger plaques broaden more
  // slowly than they lengthen so they remain attached to the canal wall.
  const width=factor<1?factor:factor**Number(meta.sp_size_width_power??.55);
  const depth=factor<1?factor:factor**Number(meta.sp_size_depth_power??.18);
  return ([x,y,z])=>{
    const nextY=pivot[1]+(y-pivot[1])*factor,a=wall(y),b=wall(nextY);
    return [b[1]+(x-a[1])*width,nextY,b[2]+(z-a[2])*depth];
  };
}
