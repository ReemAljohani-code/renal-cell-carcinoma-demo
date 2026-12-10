import data from './renal.json';
export interface ReferenceStage {
  code: string;
  summary: string;
  structure: string;
  extent: number;
  sizeMm?: number;
  visualCue?: 'local' | 'in-situ' | 'size' | 'wall' | 'surface' | 'adjacent' | 'vessel' | 'bone' | 'nerve' | 'nodes' | 'distant' | 'bilateral' | 'residual' | 'sections';
  visualLabel?: string;
}
export interface ProtocolProfile {
  id: string;
  name: string;
  shortName: string;
  group: string;
  protocolIds: string[];
  organ: string;
  visual: 'wall' | 'solid' | 'surface' | 'skin' | 'bone' | 'eye' | 'regional';
  edition: string;
  source: { url: string; version: string; pages: string; checked: string };
  scope: string;
  caveat: string;
  stages: ReferenceStage[];
  layers?: string[];
  histologies?: ProtocolProfile[];
}

export const renalProfile = data as ProtocolProfile;
