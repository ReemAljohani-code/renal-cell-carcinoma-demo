import { MeshStandardMaterial, Vector3 } from "three";

// Analytic materials remain crisp during zoom and do not require texture fetches.
// Tissue relief is illustrative gross detail, not microscopic diagnostic data.
export const tissueNoiseGLSL = `
float tissueHash(vec3 p) { return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
float tissueNoise(vec3 p) {
  vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(tissueHash(i),tissueHash(i+vec3(1,0,0)),f.x),
    mix(tissueHash(i+vec3(0,1,0)),tissueHash(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(tissueHash(i+vec3(0,0,1)),tissueHash(i+vec3(1,0,1)),f.x),
    mix(tissueHash(i+vec3(0,1,1)),tissueHash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float tissueFbm(vec3 p) {
  return .57*tissueNoise(p) + .28*tissueNoise(p*2.07+3.1) + .15*tissueNoise(p*4.13+7.7);
}
`;
export function addTissueSurface(
  material: MeshStandardMaterial,
  kind: "organ" | "bowel" | "vessel" | "tumor",
) {
  const tumor = kind === "tumor";
  // Uniforms let confirmed involvement alter the actual vessel wall. There is
  // deliberately no synthetic cord spanning from the tumour to a distant artery.
  const involvement = {
    active: { value: 0 },
    point: { value: new Vector3() },
  };
  material.userData.involvement = involvement;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.invasionActive = involvement.active;
    shader.uniforms.invasionPoint = involvement.point;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vTissuePosition;\nvarying vec3 vTissueWorld;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvTissuePosition = position;\nvTissueWorld=(modelMatrix*vec4(position,1.0)).xyz;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vTissuePosition;\nvarying vec3 vTissueWorld;\nuniform float invasionActive;\nuniform vec3 invasionPoint;\n" +
          tissueNoiseGLSL,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        vec3 tissueP=vTissuePosition;
        float coarse=tissueFbm(tissueP*7.0);
        float fine=tissueFbm(tissueP*105.0);
        float warp=tissueFbm(tissueP*12.0);
        vec3 fibrousP=vec3(tissueP.x*30.0+warp*6.0, tissueP.y*65.0+warp*12.0, tissueP.z*23.0);
        float fibres=tissueFbm(fibrousP);
        float bundles=1.0-smoothstep(.055,.16,abs(fibres-.5));
        float clefts=smoothstep(.59,.75,tissueFbm(tissueP*24.0+warp*2.0));
        float tinyDucts=smoothstep(.73,.86,tissueNoise(tissueP*75.0));
        diffuseColor.rgb *= ${tumor ? ".82+.26*coarse" : ".80+.22*coarse+.13*fine"};
        ${
          tumor
            ? `
          // Cream collagen bundles with pink-tan parenchymal remnants. Clefts
          // are shallow and irregular; there are no repeated painted circles.
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.68,.46,.30),bundles*.23);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.12,.07),clefts*.10);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.17,.065,.029),tinyDucts*.03);
        `
            : ""
        }
        float involvementMask=invasionActive*(1.0-smoothstep(.13,.36,distance(vTissueWorld,invasionPoint)));
        float involvementGrain=tissueFbm(tissueP*29.0);
        // Warm mural change leaves the native arterial/venous colour readable.
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.43,.16,.055),involvementMask*(.28+.40*involvementGrain));
      `,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        ${tumor ? "roughnessFactor=clamp(.39+.23*coarse+.12*fine,.38,.73);" : ""}
      `,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        float tissueHeight=(${tumor ? ".42*bundles-.24*clefts+.16*fibres+.08*fine" : "fine"}) * ${kind === "vessel" ? ".0008" : tumor ? ".0015" : ".003"};
        vec3 tissueQ0=dFdx(-vViewPosition), tissueQ1=dFdy(-vViewPosition);
        vec3 tissueR1=cross(tissueQ1,normal), tissueR2=cross(normal,tissueQ0);
        float tissueDet=dot(tissueQ0,tissueR1);
        normal=normalize(abs(tissueDet)*normal-sign(tissueDet)*(dFdx(tissueHeight)*tissueR1+dFdy(tissueHeight)*tissueR2));
      `,
      );
  };
  material.customProgramCacheKey = () => `stagepath-tissue-${kind}-6`;
  return material;
}


/** Fine relief for the authored specimens; preserve their baked tissue colors.
 * Procedural detail is gross illustrative texture, not diagnostic histology.
 */
export function addSpecimenSurface(material: MeshStandardMaterial, surface: 'organ'|'mucosa'|'muscle'|'longitudinal'|'fat'|'tumor'|'vessel') {
  const muscle=surface==='muscle'||surface==='longitudinal';
  const direction=surface==='longitudinal'?'vec3(p.x*85.0,p.y*9.0,p.z*70.0)':'vec3(p.x*9.0,p.y*85.0,p.z*70.0)';
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vSpecimenPosition;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvSpecimenPosition=position;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vSpecimenPosition;\n'+tissueNoiseGLSL)
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec3 p=vSpecimenPosition;
        float grain=tissueFbm(p*96.0);
        float meso=tissueFbm(p*24.0);
        float strand=tissueFbm(${direction}+tissueFbm(p*8.0)*2.5);
        float relief=${muscle?'strand*.7+grain*.3':surface==='fat'?'meso*.75+grain*.25':surface==='tumor'?'meso*.55+grain*.45':'grain'};
        diffuseColor.rgb *= ${muscle?'.87+.20*strand+.05*grain':surface==='tumor'?'.84+.22*meso+.10*grain':'.91+.14*grain+.04*meso'};
      `)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+${surface==='mucosa'?'.08*grain-.13':surface==='fat'?'.12*grain-.07':'.15*grain-.07'},.31,.78);
      `)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        float reliefHeight=relief*${surface==='vessel'?'.0007':surface==='fat'?'.006':surface==='tumor'?'.0045':muscle?'.0035':'.0025'};
        vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition);
        vec3 r1=cross(q1,normal),r2=cross(normal,q0);
        float det=dot(q0,r1);
        normal=normalize(abs(det)*normal-sign(det)*(dFdx(reliefHeight)*r1+dFdy(reliefHeight)*r2));
      `);
  };
  material.customProgramCacheKey=()=>`stagepath-specimen-${surface}-1`;
  return material;
}
