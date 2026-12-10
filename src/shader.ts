export const VERT = `#version 300 es
in vec2 aPos;
void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }
`;

export const FRAG = `#version 300 es
precision highp float;
out vec4 outColor;

uniform vec2  uRes;
uniform float uTime;
uniform float uHorizon;   // 0..1 from bottom
uniform float uCalm;      // 1 = full swell, 0 = glass
uniform int   uOct;       // wave octaves (quality)
uniform int   uClouds;    // cloud octaves (quality)
uniform vec3  uTop, uMid, uHor;
uniform vec3  uSunCol, uSunDir;
uniform vec3  uMoonDir;
uniform float uStars;
uniform vec3  uDeep, uShallow;
uniform float uWave;      // finish wave progress, <0 off
uniform float uBloom;
uniform float uExposure;
uniform vec2  uPointer;   // -1..1, for a faint parallax

const float CAM = 1.25;
const float FOCAL = 0.8;

float hash12(vec2 p){
  vec3 p3 = fract(vec3(p.xyx) * .1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.0-2.0*f);
  return mix(mix(hash12(i), hash12(i+vec2(1,0)), f.x),
             mix(hash12(i+vec2(0,1)), hash12(i+vec2(1,1)), f.x), f.y);
}
float fbm(vec2 p, int oct){
  float a = .5, s = 0.;
  for(int i=0;i<4;i++){
    if(i>=oct) break;
    s += a*noise(p); p = p*2.03 + 7.1; a *= .5;
  }
  return s;
}

vec3 skyCol(vec3 rd, bool refl){
  float e = max(rd.y, 0.0);
  vec3 c = mix(uHor, uMid, smoothstep(0.0, 0.16, e));
  c = mix(c, uTop, smoothstep(0.10, 0.62, e));
  // sun
  float sd = max(dot(rd, uSunDir), 0.0);
  float vis = smoothstep(-0.10, 0.06, uSunDir.y);
  vec3 sunGlow = uSunCol * (pow(sd, 6.0)*0.22 + pow(sd, 44.0)*0.45 + pow(sd, 400.0)*0.7 + smoothstep(0.99962, 0.99986, sd)*2.4) * vis;
  // warm low horizon band toward the sun
  float band = exp(-e*9.0) * pow(max(dot(normalize(vec3(rd.x,0.0,rd.z)), normalize(vec3(uSunDir.x,0.0,uSunDir.z))),0.0), 3.0);
  c += uSunCol * band * 0.38 * vis;
  c += sunGlow;
  // clouds
  if(uClouds > 0 && rd.y > 0.0){
    vec2 cp = rd.xz / (rd.y + 0.12) * 0.55 + vec2(uTime*0.006, 0.0);
    float cl = fbm(cp*1.3, uClouds);
    cl = smoothstep(0.50, 0.86, cl) * smoothstep(0.0, 0.10, rd.y);
    vec3 cc = mix(uMid*0.9, uSunCol, 0.35 + 0.5*pow(sd, 3.0)*vis);
    cc = mix(cc, uHor*1.05, 0.25);
    c = mix(c, cc, cl*0.42);
  }
  // moon: a lit sphere with soft maria
  float mvis = smoothstep(-0.08, 0.05, uMoonDir.y);
  float md = dot(rd, uMoonDir);
  if(mvis > 0.0 && md > 0.97){
    vec3 mr = normalize(cross(uMoonDir, vec3(0.0,1.0,0.0)));
    vec3 mu = cross(mr, uMoonDir);
    vec2 mp = vec2(dot(rd, mr), dot(rd, mu)) / 0.0165;
    float ml = length(mp);
    float disc = smoothstep(1.0, 0.9, ml);
    float sph = sqrt(max(1.0 - ml*ml, 0.0));
    float maria = fbm(mp*2.2 + 3.0, 3);
    vec3 mc = mix(vec3(0.70,0.74,0.82), vec3(0.95,0.96,0.98), smoothstep(0.35,0.7,maria));
    mc *= 0.62 + 0.5*sph;
    c += mc * disc * 1.15 * mvis;
  }
  c += vec3(0.42, 0.54, 0.78) * (pow(max(md,0.0), 60.0)*0.16 + pow(max(md,0.0), 500.0)*0.28) * mvis;
  // stars
  if(uStars > 0.01 && rd.y > 0.02){
    vec2 sp = rd.xz / (rd.y + 0.35) * 46.0;
    vec2 cell = floor(sp);
    vec2 f = fract(sp) - 0.5;
    float h = hash12(cell);
    if(h > 0.94){
      vec2 off = vec2(hash12(cell+3.1), hash12(cell+9.7)) - 0.5;
      float d = length(f - off*0.6);
      float tw = 0.6 + 0.4*sin(uTime*(1.2+h*2.0) + h*60.0);
      float b = smoothstep(0.17, 0.0, d) * (0.5 + 0.9*hash12(cell+1.7)) * tw;
      float fade = smoothstep(0.02, 0.18, rd.y);
      c += vec3(0.85,0.92,1.0) * b * uStars * fade * (refl ? 0.55 : 1.0);
    }
  }
  return c;
}

// directional swell. returns height, and gradient in xz
vec3 swell(vec2 p, float t, float fade){
  float h = 0.0; vec2 g = vec2(0.0);
  float amp = 0.20, k = 0.55, ang = 0.35;
  for(int i=0;i<6;i++){
    if(i>=uOct) break;
    vec2 d = vec2(cos(ang), sin(ang));
    float w = sqrt(9.8*k) * 0.55;
    float warp = 0.8*sin(dot(p, vec2(-d.y, d.x))*k*0.35 + t*0.23 + float(i));
    float ph = k*dot(d, p) + w*t + warp;
    float e = exp(sin(ph) - 1.0);
    h += amp * e;
    g += amp * e * cos(ph) * k * d;
    k *= 1.78; amp *= 0.55; ang += 1.23;
  }
  return vec3(h, g);
}

float vig(vec2 uv){ return 1.0 - 0.28*dot(uv*vec2(0.9,1.1), uv*vec2(0.9,1.1)); }

void main(){
  vec2 fc = gl_FragCoord.xy;
  vec2 uv = (fc - 0.5*uRes) / uRes.y;
  float yh = uHorizon - 0.5;
  uv.x += uPointer.x * 0.006;
  vec3 rd = normalize(vec3(uv.x, (uv.y - yh) , -FOCAL));
  vec3 ro = vec3(0.0, CAM, 0.0);
  vec3 col;
  float t = uTime;

  if(rd.y >= -0.0006){
    col = skyCol(rd, false);
    // soften the seam
    float seam = smoothstep(0.0, 0.004, rd.y);
    vec3 water = mix(uDeep, uHor, 0.55);
    col = mix(water, col, seam);
  } else {
    float dist = CAM / -rd.y;
    vec3 p = ro + rd * dist;
    float fade = 1.0 / (1.0 + dist*0.045);
    vec3 s = swell(p.xz, t, fade);
    float h = s.x; vec2 g = s.yz * uCalm;
    h *= uCalm;

    // finish wave: a long crest sweeping in from far to near, slightly diagonal
    float bump = 0.0;
    float crestFoam = 0.0;
    if(uWave >= 0.0){
      float depth = -p.z;
      float c = depth + p.x*0.16;
      float zc = mix(95.0, -2.0, uWave);
      float sig = 3.0 + max(zc,0.0)*0.14;
      float q = (c - zc);
      // steep front (nearer the viewer), long gentle back
      float sg = q < 0.0 ? sig*0.55 : sig*1.6;
      bump = exp(-q*q/(sg*sg));
      float A = 2.4 * smoothstep(0.0, 0.12, uWave) * (1.0 - smoothstep(0.9, 1.0, uWave));
      float dbump = -2.0*q/(sg*sg) * bump * A;
      h += bump * A;
      g += vec2(dbump*0.16, -dbump) * (1.0 + dist*0.045) / (1.0 + dist*0.007);
      float crest = exp(-pow((q + sig*0.12)/(sig*0.42), 2.0));
      crestFoam = crest * A * smoothstep(0.25, 0.8, fbm(p.xz*vec2(1.3, 3.4) + vec2(t*0.5, 0.0), 3));
      bump *= A;
    }

    // micro ripples for glitter, only near
    float near = exp(-dist*0.035) * uCalm;
    vec2 rp = p.xz*3.1;
    vec2 ripple = vec2(sin(rp.x*1.7 + t*1.3 + sin(rp.y)) , cos(rp.y*1.9 - t*1.1 + sin(rp.x))) * 0.045 * near;

    vec3 n = normalize(vec3(-g.x*fade - ripple.x, 1.0, -g.y*fade - ripple.y));
    vec3 r = reflect(rd, n);
    r.y = max(abs(r.y), 0.012);

    float cosv = clamp(dot(n, -rd), 0.0, 1.0);
    float fr = 0.03 + 0.97*pow(1.0 - cosv, 5.0);
    fr = clamp(fr * 1.05, 0.0, 1.0);

    vec3 refl = skyCol(r, true);

    // body: deep colour, brightened toward crests and by sun
    float sss = smoothstep(0.05, 0.55, h*1.6) * (0.35 + 0.65*max(uSunDir.y*2.0 + 0.2, 0.0));
    vec3 body = mix(uDeep, uShallow, clamp(sss*0.85 + 0.12, 0.0, 1.0));
    body += uSunCol * 0.04 * pow(max(dot(n, normalize(uSunDir + vec3(0,0.0,0))), 0.0), 2.0) * max(uSunDir.y+0.1,0.0);

    col = mix(body, refl, fr);

    // sun and moon glitter
    float sv = smoothstep(-0.06, 0.04, uSunDir.y);
    float sp = max(dot(r, uSunDir), 0.0);
    col += uSunCol * (pow(sp, 900.0)*7.0 + pow(sp, 120.0)*0.9 + pow(sp, 16.0)*0.12) * sv * (0.35 + 0.65*uCalm);
    float mv = smoothstep(-0.05, 0.05, uMoonDir.y);
    float mp = max(dot(r, uMoonDir), 0.0);
    col += vec3(0.62,0.74,0.95) * (pow(mp, 700.0)*4.0 + pow(mp, 90.0)*0.5) * mv * (0.4 + 0.6*uCalm);

    // foam on the finish wave and the biggest crests
    float foam = smoothstep(0.5, 1.4, crestFoam) + smoothstep(0.62, 0.95, h*uCalm*1.0) * 0.18 * exp(-dist*0.05);
    col = mix(col, vec3(0.92,0.96,0.97)*(0.5+0.5*max(uSunDir.y+0.2,0.0)+0.2), clamp(foam,0.0,1.0)*0.62);

    // haze toward horizon
    float hz = 1.0 - exp(-dist*0.0105);
    col = mix(col, mix(uHor, uMid, 0.18), hz*0.80);
  }

  // finish bloom: warm light that swells and recedes
  if(uBloom > 0.0){
    float gl = exp(-abs(uv.y - yh)*3.2);
    vec3 bc = mix(vec3(1.0,0.82,0.58), vec3(0.75,0.85,1.0), clamp(-uSunDir.y*3.0,0.0,1.0));
    col += bc * uBloom * (0.10 + 0.34*gl);
  }

  col *= uExposure;
  col = 1.0 - exp(-col*1.25);
  col = pow(col, vec3(0.92));
  col *= vig(uv);
  // dithering and faint grain
  float gr = hash12(fc + fract(uTime)*91.7) - 0.5;
  col += gr * 0.022;
  outColor = vec4(col, 1.0);
}
`;
