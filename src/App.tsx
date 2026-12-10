import {lazy, Suspense, useState} from 'react';
import {Eye, Layers3, RotateCcw} from 'lucide-react';
import {renalProfile as profile} from './registry/profiles';
import {clampRenalSize, renalCentimeters, renalSizeMax, renalSizeStage} from './renalSize';
import {ThemeToggle} from './components/ThemeToggle';
import {Modal} from './components/Modal';
const SpatialAnatomy = lazy(() => import('./engines/SpatialAnatomy'));

export default function App() {
  const [index, setIndex] = useState(0);
  const [labels, setLabels] = useState(true);
  const [resetKey, setResetKey] = useState(0);
  const [about, setAbout] = useState(false);
  const [tumorSize, setTumorSize] = useState(30);
  const stage = renalSizeStage(profile, tumorSize, profile.stages[index]);
  const activeIndex = profile.stages.findIndex(item => item.code === stage.code);
  const resizable = /^pT[12][ab]$/.test(stage.code);
  function select(i:number) { setIndex(i); setTumorSize(profile.stages[i].sizeMm ?? 30); }
  function resize(size:number) { if(Number.isFinite(size))setTumorSize(clampRenalSize(size)); }
  const sourceUrl = profile.source.url + '#page=8';
  function reset() { select(0); setLabels(true); setResetKey(value => value + 1); }
  return <div className="app-shell renal-demo">
    <a className="skip-link" href="#main-content">Skip to anatomy</a>
    <header className="app-header">
      <nav aria-label="Main navigation"><button onClick={() => setAbout(true)}>About & sources</button></nav>
      <div className="header-meta"><div className="creator-credit"><span>Developed by</span><strong>Reem Aljohani</strong></div><ThemeToggle/></div>
    </header>
    <main id="main-content" className="main-content">
      <div className="workspace-breadcrumb">Genitourinary · Kidney</div>
      <section className="module-heading"><div className="module-title"><div><h1>{profile.name}</h1><div className="module-meta">{profile.edition}</div></div></div></section>
      <div className="explorer-grid reference-grid">
        <section className="anatomy-workspace" aria-label="Protocol anatomy reference">
          <div className="canvas-toolbar"><span><span className="live-dot"/>3D spatial anatomy</span><div>
            <button className="toolbar-button" aria-pressed={labels} onClick={() => setLabels(!labels)}><Eye size={15}/>Labels</button>
            <button className="toolbar-button" aria-label="Reset reference" onClick={reset}><RotateCcw size={15}/>Reset</button>
          </div></div>
          <div className="reference-controls"><span className="eyebrow">EXPLORE A CATEGORY</span>
            <div className="reference-stage-tabs" role="group" aria-label="Category scenarios">{profile.stages.map((item, i) => <button key={item.code} aria-label={`View ${item.code} scenario`} aria-pressed={i===activeIndex} className={i===activeIndex?'active':''} onClick={() => select(i)}>{item.code}</button>)}</div>
            <div className="reference-control-bottom"><span>{activeIndex+1} / {profile.stages.length}</span><button disabled={activeIndex===0} onClick={() => select(activeIndex-1)}>Previous</button><button disabled={activeIndex===profile.stages.length-1} onClick={() => select(activeIndex+1)}>Next</button></div>
            <div className="renal-size-controls">
              {resizable ? <><label htmlFor="renal-size">Tumor size <output>{renalCentimeters(stage.sizeMm!)} cm</output></label><input id="renal-size" aria-label="Tumor size in centimeters" type="range" min="0.1" max={renalSizeMax/10} step="0.01" value={renalCentimeters(stage.sizeMm!)} onChange={e=>resize(e.currentTarget.valueAsNumber*10)}/><small>Drag the golden tumor left or right to resize it. Confined to kidney.</small></> : <small>Explore invasion with the category buttons or ↕ handle. Size alone does not determine these categories.</small>}
            </div>
          </div>
          <div className="protocol-canvas"><Suspense fallback={<div className="model-loading">Loading kidney anatomy…</div>}><SpatialAnatomy profile={profile} stage={stage} labels={labels} normal={false} resetKey={resetKey} onStageChange={select} onSizeChange={resizable?resize:undefined} sizeMax={renalSizeMax}/></Suspense></div>
          <div className="canvas-bottom"><span className="tumor-key"><i/>Spatial category scenarios</span><span className="model-review">CAP {profile.source.version}</span></div>
        </section>
        <aside className="stage-panel reference-panel" aria-label="Category reference">
          <div className="stage-result" aria-live="polite" aria-atomic="true"><div className="eyebrow"><span className="live-dot"/>pT CATEGORY</div><div className="stage-value" data-testid="stage-category">{stage.code}</div><div className="stage-divider"/><h3>Illustrated criterion</h3><p>{stage.summary}</p><div className="structure-pill"><Layers3 size={14}/>{stage.structure}</div></div>
          <div className="reference-scope"><h3>Scope</h3><p>{profile.scope}</p></div>
          <div className="clinical-note"><p>{profile.caveat}</p></div>
          <a className="reference-source" href={sourceUrl} target="_blank" rel="noreferrer">CAP source · pp. {profile.source.pages}</a>
          <div className="review-label"><span/>Medical review pending</div>
        </aside>
      </div>
      <footer className="page-footer"><span>Developed by Reem Aljohani · Educational use</span><button onClick={() => setAbout(true)}>About & sources</button></footer>
    </main>
    {about&&<Modal title="About this demonstration" onClose={() => setAbout(false)}><div className="source-content">
      <p>Developed by <strong>Reem Aljohani</strong>.</p>
      <p>Explore renal cell carcinoma through an original rotatable kidney specimen and eight illustrative pT category examples. Drag the golden tumor left or right to resize a kidney-confined example (0.1–11 cm), or use the size slider. Its category updates with the greatest dimension. Select invasion examples with the category buttons or vertical handle. Drag the surrounding anatomy to rotate, scroll or pinch to zoom, and select structures to inspect them.</p>
      <p>The examples are separate scenarios, not a simulation of one patient's tumor progression. They retain the source edition and criteria from the existing project. Medical and anatomical review remains pending.</p>
      <h3>Source</h3><p><a href={sourceUrl} target="_blank" rel="noreferrer">CAP Kidney Resection {profile.source.version}, pages {profile.source.pages}</a> · {profile.edition}</p>
      <p>The 3D anatomy is an original teaching illustration, not a patient reconstruction. This demonstration does not determine clinical stage, prognosis, or treatment. CAP and AJCC do not endorse this application.</p>
    </div></Modal>}
  </div>;
}
