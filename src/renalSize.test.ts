import {describe,it,expect,beforeAll} from 'vitest';
import {readFileSync} from 'node:fs';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import type {Object3D} from 'three';
import {renalProfile} from './registry/profiles';
import {renalCentimeters,renalSizeCode,renalSizeStage} from './renalSize';
import {readBlenderSpecimen} from './anatomy/spatial/blenderAssets';

describe('kidney-confined size categories',()=>{
  it.each([[1,'pT1a'],[40,'pT1a'],[40.1,'pT1b'],[70,'pT1b'],[70.1,'pT2a'],[100,'pT2a'],[100.1,'pT2b'],[110,'pT2b']])('%s mm → %s',(size,code)=>expect(renalSizeCode(Number(size))).toBe(code));
  it('keeps invasion criteria independent of size',()=>{
    for(const stage of renalProfile.stages.slice(4))expect(renalSizeStage(renalProfile,1,stage)).toBe(stage);
  });
});

describe('interactive Blender renal specimen',()=>{
  let scene:Object3D;
  beforeAll(async()=>{
    const file=readFileSync(new URL('../public/models/kidney.glb',import.meta.url));
    scene=(await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength), '')).scene;
  });
  function model(size:number){return readBlenderSpecimen(scene,renalProfile,renalSizeStage(renalProfile,size,renalProfile.stages[0]),true);}
  function dispose(m:ReturnType<typeof model>){[...m.specimen.parts,...m.finding.parts].forEach(p=>p.geometry.dispose());}
  it('matches greatest dimension and preserves the opened face across all boundaries',()=>{
    for(const size of [1,10,30,40,40.1,55,70,70.1,85,100,100.1,110]){
      const m=model(size);
      expect(m.specimen.parts.length).toBe(31);
      const primary=m.finding.parts.find(p=>p.id==='renal-primary')!;
      primary.geometry.computeBoundingBox();
      const box=primary.geometry.boundingBox!;
      expect((box.max.y-box.min.y)*30).toBeCloseTo(size,2);
      const cut=m.finding.parts.find(p=>p.id==='renal-primary-cut')!;
      cut.geometry.computeBoundingBox();
      expect(cut.geometry.boundingBox!.min.z).toBeGreaterThan(.016);
      expect(cut.geometry.boundingBox!.max.z).toBeLessThan(.020);
      expect(primary.label).toContain(`${renalCentimeters(size)} cm`);
      for(const part of [...m.specimen.parts,...m.finding.parts])expect(Array.from(part.geometry.attributes.position.array).every(Number.isFinite)).toBe(true);
      dispose(m);
    }
  });
  it('does not mutate cached geometry and leaves vessels fixed while tumor grows',()=>{
    const a=model(30),b=model(100),c=model(30);
    for(const id of ['renal-primary'])expect(Array.from(a.finding.parts.find(p=>p.id===id)!.geometry.attributes.position.array)).toEqual(Array.from(c.finding.parts.find(p=>p.id===id)!.geometry.attributes.position.array));
    const vessel=a.specimen.parts.find(p=>p.id==='aorta')??a.specimen.parts.find(p=>p.label==='Abdominal aorta')!;
    expect(Array.from(vessel.geometry.attributes.position.array)).toEqual(Array.from(b.specimen.parts.find(p=>p.id===vessel.id)!.geometry.attributes.position.array));
    [a,b,c].forEach(dispose);
  });
});
