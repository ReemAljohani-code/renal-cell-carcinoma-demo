import type {ProtocolProfile, ReferenceStage} from './registry/profiles';

// Greatest dimension in millimeters; applies only while confined to kidney.
// AJCC 8 / CAP Kidney: <=4 cm, >4–7 cm, >7–10 cm, >10 cm.
export const renalSizeMax = 110;
export function renalCentimeters(mm:number) { return Number((mm/10).toFixed(2)); }
export function clampRenalSize(size:number) {
  return Math.round(Math.max(1, Math.min(renalSizeMax, size)) * 10) / 10;
}
export function renalSizeCode(size:number) {
  return size<=40?'pT1a':size<=70?'pT1b':size<=100?'pT2a':'pT2b';
}
export function renalSizeStage(profile:ProtocolProfile, size:number, extent:ReferenceStage):ReferenceStage {
  if (!/^pT[12][ab]$/.test(extent.code)) return extent;
  const value=clampRenalSize(size);
  const base=profile.stages.find(s=>s.code===renalSizeCode(value))!;
  const criterion=value<=40?'At most 4 cm.':value<=70?'Over 4 cm through 7 cm.':value<=100?'Over 7 cm through 10 cm.':'Over 10 cm.';
  return {...base,sizeMm:value,summary:`Kidney-confined tumor measures ${renalCentimeters(value)} cm in greatest dimension. ${criterion}`};
}
