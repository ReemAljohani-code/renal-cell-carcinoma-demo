import type { BufferGeometry, MeshStandardMaterial } from 'three';
export type Point3 = [number, number, number];
export interface SpecimenPart {
  id: string;
  label: string;
  geometry: BufferGeometry;
  color: string;
  kind?: 'organ' | 'bowel' | 'vessel' | 'tumor' | 'bone';
  position?: Point3;
  rotation?: Point3;
  opacity?: number;
  labelPoint?: Point3;
  labelPriority?: number;
  outer?: boolean;
  material?: MeshStandardMaterial;
  surface?: 'organ' | 'mucosa' | 'muscle' | 'longitudinal' | 'fat' | 'tumor' | 'vessel';
}
export interface SpatialSpecimen {
  title: string;
  parts: SpecimenPart[];
  mmPerUnit: number;
  // A teaching location, not a claim about the patient's primary site.
  focus?: Point3;
  note?: string;
  view?: Point3;
}

export interface SpatialFinding {parts:SpecimenPart[]; reveal:boolean; revealIds?:string[]; landmarkIds?:string[]; view?:Point3; title:string; supported:boolean}
