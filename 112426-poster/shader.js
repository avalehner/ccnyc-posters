export const vertexShader = /* glsl */ `
  attribute vec3 aText;
  uniform float uProgress;
  uniform float uRelease;
  uniform float uPhase;
  uniform float uWaveSpread;
  uniform float uDotSize;
  uniform float uFieldRadius;
  uniform float uFoldStrength;
  uniform float uDepth;
  varying float vAlpha;

  float ease(float t) {
    return t*t*t*(t*(t*6.0-15.0)+10.0);
  }

  // Smooth local attraction plus a broad raised rim around each depression.
  // Sampling the original coordinates keeps neighboring trajectories coherent.
  vec3 pocket(vec2 point, vec2 center, float width, float strength) {
    vec2 delta = center - point;
    float q = dot(delta, delta) / (width * width);
    float weight = exp(-q);
    vec2 pull = delta * weight * strength;
    float fold = (1.8*q - 1.0) * weight * strength;
    return vec3(pull, fold);
  }

  void main() {
    // Fixed source regions launch the same outward fronts on gather and release.
    // Distance, rather than an unrelated breathing clock, determines onset.
    vec2 c1 = vec2(-0.18, 0.15);
    vec2 c2 = vec2(0.18, 0.06);
    vec2 c3 = vec2(-0.02, -0.21);
    vec3 distances = vec3(length(position.xy-c1), length(position.xy-c2),
                          length(position.xy-c3));
    vec3 arrivals = clamp(distances / (uFieldRadius*1.35)
                         + vec3(0.0, 0.07, 0.14), 0.0, 1.0);
    float arrival = min(arrivals.x, min(arrivals.y, arrivals.z));
    float delay = arrival*uWaveSpread;
    float local = ease(clamp((uProgress-delay)/(1.0-uWaveSpread), 0.0, 1.0));
    float gathered = mix(local, 1.0-local, uRelease);

    // Blend only nearby source basins; the earliest front drives motion.
    vec3 weights = exp(-32.0*(arrivals-vec3(arrival)));
    weights /= dot(weights, vec3(1.0));
    vec2 anchor = c1*weights.x + c2*weights.y + c3*weights.z;

    // The fold itself is the traveling contraction/expansion front. It deepens
    // as the front reaches a region, then relaxes after that region has passed.
    vec3 front = clamp((vec3(uProgress)-arrivals*uWaveSpread)
                       /(1.0-uWaveSpread), 0.0, 1.0);
    vec3 pulse = sin(3.14159265*front);
    vec3 strength = vec3(0.18) + 0.82*pulse;
    vec3 widths = vec3(0.17) - 0.05*pulse;
    vec3 folds = pocket(position.xy, c1, widths.x, strength.x)
               + pocket(position.xy, c2, widths.y, strength.y)
               + pocket(position.xy, c3, widths.z, strength.z);

    // Fade deformation near the rim to retain the circular silhouette.
    float radius = length(position.xy) / uFieldRadius;
    float rim = 1.0 - smoothstep(0.65, 1.0, radius);
    float folding = uFoldStrength * rim;
    float breath = 0.025*sin(7.0*position.x + uPhase)
                        * cos(6.0*position.y - uPhase);
    vec3 field = position;
    field.xy += folds.xy * folding;
    field.z = (folds.z*uDepth + breath) * folding;

    // A restrained perspective cue makes depth visible with the orthographic
    // poster camera. The unmodified text positions remain precisely aligned.
    field.xy /= 1.0 - 0.65*field.z;
    // Pull through a compressed neighborhood of the source before resolving
    // into text. Releasing traverses this same neighborhood in reverse, so the
    // field balloons out from the source instead of uniformly scaling up.
    vec3 funnel = vec3(anchor, -uDepth*uFoldStrength);
    vec3 throat = funnel + 0.30*(field-vec3(anchor, 0.0));
    vec3 p;
    if (gathered < 0.55) {
      float pull = ease(gathered/0.55);
      p = mix(field, throat, pull);
    } else {
      float settle = ease((gathered-0.55)/0.45);
      p = mix(throat, aText, settle);
    }
    float depthShade = clamp(0.76 + p.z*1.5, 0.40, 0.95);
    vAlpha = mix(depthShade, 0.95, gathered);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = uDotSize;
  }
`;

export const fragmentShader = /* glsl */ `
  varying float vAlpha;
void main() {
    float radius = length(gl_PointCoord - vec2(0.5));
    float coverage = 1.0 - smoothstep(0.3, 0.5, radius);
    // Depth shading settles to constant brightness when the text forms.
    gl_FragColor = vec4(vec3(1.0), vAlpha * coverage);
  }  
`;

//     void main() {
//     gl_FragColor = vec4(vec3(1.0), 0.95);
//   }
