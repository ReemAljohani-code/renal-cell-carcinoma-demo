import {useEffect, useState} from 'react';
import {clampRenalSize, renalCentimeters, renalSizeMax} from '../renalSize';

export function RenalSizeControls({sizeMm,onChange,resetKey}:{sizeMm?:number;onChange:(mm:number)=>void;resetKey:number}) {
  const [draft,setDraft]=useState(sizeMm===undefined?'':String(renalCentimeters(sizeMm)));
  useEffect(()=>setDraft(sizeMm===undefined?'':String(renalCentimeters(sizeMm))),[sizeMm,resetKey]);

  function commit() {
    const value=draft.trim()===''?NaN:Number(draft);
    const next=Number.isFinite(value)?clampRenalSize(value*10):sizeMm!;
    setDraft(String(renalCentimeters(next)));
    onChange(next);
  }

  if(sizeMm===undefined)return <small>Explore invasion with the category buttons or ↕ handle. Size alone does not determine these categories.</small>;
  return <>
    <div className="renal-size-header">
      <label htmlFor="renal-size-number">Tumor size</label>
      <div className="renal-size-value">
        <input id="renal-size-number" aria-label="Enter tumor size in centimeters" aria-describedby="renal-size-help"
          type="number" inputMode="decimal" min="0.1" max={renalSizeMax/10} step="0.01" value={draft}
          onChange={e=>{
            setDraft(e.currentTarget.value);
            const value=e.currentTarget.valueAsNumber;
            // Preserve incomplete input while typing; apply valid sizes immediately.
            if(Number.isFinite(value)&&value>=.1&&value<=renalSizeMax/10)onChange(clampRenalSize(value*10));
          }}
          onBlur={commit}
          onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur();}}}/>
        <span>cm</span>
      </div>
    </div>
    <input id="renal-size" aria-label="Tumor size in centimeters" type="range" min="0.1" max={renalSizeMax/10} step="0.01"
      value={renalCentimeters(sizeMm)} onChange={e=>onChange(clampRenalSize(e.currentTarget.valueAsNumber*10))}/>
    <small id="renal-size-help">Enter 0.1–11 cm, use the slider, or drag the golden tumor left or right. Confined to kidney.</small>
  </>;
}
