export const FULL = `in vec2 a; out vec2 uv; void main(){ uv = a; gl_Position = vec4(a*2.-1., 0., 1.); }`;

const NOISE = `
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float luma(vec3 c){ return dot(c, vec3(.2126,.7152,.0722)); }`;

/** Halves a picture, softly (13 taps). */
export const DOWN = `in vec2 uv; out vec4 o; uniform sampler2D s; uniform vec2 px; uniform vec4 crop;
void main(){ vec2 u = crop.xy + uv*crop.zw; vec2 d = px;
 vec4 c = texture(s,u)*.125;
 c += (texture(s,u+d*vec2(-1,-1))+texture(s,u+d*vec2(1,-1))+texture(s,u+d*vec2(-1,1))+texture(s,u+d*vec2(1,1)))*.125;
 c += (texture(s,u+d*vec2(-2,-2))+texture(s,u+d*vec2(2,-2))+texture(s,u+d*vec2(-2,2))+texture(s,u+d*vec2(2,2)))*.03125;
 c += (texture(s,u+d*vec2(-2,0))+texture(s,u+d*vec2(2,0))+texture(s,u+d*vec2(0,-2))+texture(s,u+d*vec2(0,2)))*.0625;
 o = c; }`;
/** Doubles it back, adding the finer level: a wide, smooth blur. */
export const UP = `in vec2 uv; out vec4 o; uniform sampler2D s; uniform sampler2D fine; uniform vec2 px; uniform float keep;
void main(){ vec2 d=px; vec4 c = texture(s,uv)*.25;
 c += (texture(s,uv+vec2(d.x,0))+texture(s,uv-vec2(d.x,0))+texture(s,uv+vec2(0,d.y))+texture(s,uv-vec2(0,d.y)))*.125;
 c += (texture(s,uv+d)+texture(s,uv-d)+texture(s,uv+vec2(d.x,-d.y))+texture(s,uv+vec2(-d.x,d.y)))*.0625;
 o = mix(c, texture(fine,uv), keep); }`;

/**
 * The person's outline from the model is 256 px wide. Each pixel here takes the answer of the
 * nearby model pixels whose colour it shares, so the edge lands on the edge in the picture.
 */
export const MATTE = `in vec2 uv; out vec4 o; uniform sampler2D mask; uniform sampler2D vid; uniform sampler2D prev; uniform vec2 px; uniform float carry; uniform vec4 crop;
void main(){
 vec2 u = crop.xy + uv*crop.zw;
 vec3 me = texture(vid, u).rgb; float sum=0., w=0.;
 for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){
  vec2 q = u + vec2(x,y)*px*1.15; float m = texture(mask, vec2(q.x,1.-q.y)).a; vec3 c = texture(vid, q).rgb - me;
  float k = exp(-dot(c,c)*46.) * exp(-float(x*x+y*y)*.16); sum += m*k; w += k; }
 float m = smoothstep(.42,.80, sum/max(w,1e-4));
 o = vec4(mix(m, texture(prev,uv).r, carry)); }`;

/** One word. Position in stage pixels, y down. */
export const WORD_VS = `in vec2 a; out vec2 q; out vec2 screen; uniform vec4 rect; uniform vec2 stage; uniform vec3 turn; uniform vec2 pivot; uniform vec2 shift; uniform vec2 grow;
void main(){ q = a*(1.+2.*grow)-grow; vec2 p = rect.xy + q*rect.zw; p = pivot + (p-pivot)*turn.x + shift; 
 float c=cos(turn.y), s=sin(turn.y); vec2 r=p-pivot-shift; p = pivot+shift+vec2(c*r.x-s*r.y, s*r.x+c*r.y);
 screen = p/stage; gl_Position = vec4(screen.x*2.-1., 1.-screen.y*2., 0., 1.); }`;
export const WORD_FS = `in vec2 q; in vec2 screen; out vec4 o; 
uniform sampler2D atlas; uniform sampler2D world; uniform vec4 at; uniform vec2 atlasPx; uniform vec4 inkBox;
uniform vec3 sung; uniform vec3 unsung; uniform float unsungAlpha; uniform float glass; uniform float fill; uniform float soft; uniform float alpha; uniform float blur; uniform float rise; uniform float heat; uniform float line; uniform float sheen; uniform float halo; uniform vec3 smear;
${NOISE}
float cov(vec2 p, float lod){ if(p.x<0.||p.y<0.||p.x>1.||p.y>1.) return 0.; vec2 u = at.xy + p*at.zw; return textureLod(atlas, u, lod).r; }
void main(){
 vec2 p = q; 
 // Rising out of its own baseline, or coming down from above its cap line; and leaving the same ways.
 float inkTop = inkBox.y, inkH = inkBox.w;
 p.y -= rise*inkH*1.08;
 float clip = rise>.001 ? smoothstep(inkTop+inkH*1.09, inkTop+inkH*1.06, q.y) : rise<-.001 ? smoothstep(inkTop-inkH*.09, inkTop-inkH*.06, q.y) : 1.;
 float lod = max(0., log2(max(blur,1.)));
 float c;
 if(smear.z>0.){ // moving: where it has been while the shutter was open. smear: shift, and size then against size now.
  float n = hash(gl_FragCoord.xy); c = 0.; vec2 m = inkBox.xy+inkBox.zw*.5; vec2 was = m+(p-m)*smear.z+smear.xy;
  for(int i=0;i<12;i++) c += cov(mix(p, was, (float(i)+n)/12.), max(0.,lod)); c /= 12.; }
 else if(blur>1.){ vec2 r = blur/(at.zw*atlasPx); c=0.; float n = hash(gl_FragCoord.xy)*6.283;
  for(int i=0;i<8;i++){ float t=float(i)*.785+n; c+=cov(p+vec2(cos(t),sin(t))*r*(.35+.65*fract(float(i)*.618)), max(0.,lod-1.)); } c/=8.; }
 else c = cov(p, 0.);
 c *= clip; float around = 0.;
 if(halo>0.){ vec2 h = inkBox.w*.16/vec2(at.z*atlasPx.x/(at.w*atlasPx.y),1.); for(int i=0;i<8;i++){ float t=float(i)*.785; around += cov(p+vec2(cos(t),sin(t))*h*.7, 3.); } around = smoothstep(0.,.55,around/8.)*halo*alpha*mix(.6,1.,unsungAlpha)*mix(clip, 1., smoothstep(.2,0.,abs(rise))); }
 if(c<.002&&around<.002) discard;
 float x = (p.x-inkBox.x)/inkBox.z;
 float s = fill>=1. ? 1. : fill<=0. ? 0. : smoothstep(fill+soft, fill-soft, x);
 // Unsung: frosted glass that takes its light from the picture behind it.
 vec2 e = 2.5/(at.zw*atlasPx);
 float rim = clamp((cov(p+vec2(e.x,e.y),0.)-cov(p-vec2(e.x,e.y),0.))*-1., -1., 1.);
 vec3 behind = texture(world, vec2(screen.x, 1.-screen.y) + rim*.012).rgb;
 vec3 frost = mix(unsung, behind*.72+.05+.13*(1.-smoothstep(.0,.35,luma(behind))), glass) + max(rim,0.)*.6*glass;
 float edge = fill>0.&&fill<1. ? exp(-pow((x-fill)*7.,2.)) : 0.;
 vec3 lit = sung*(1.+heat*.55+edge*.35);
 lit += sheen*.10*(1.-q.y);
 vec3 col = mix(frost, lit, s);
 float al = c*alpha*mix(unsungAlpha, 1., max(s, edge*.4));
 o = vec4(col*al, al+around*(1.-al)); }`;

/** Puts it together: picture, words, the person in front of them, words in front of everyone. */
export const SCENE = `in vec2 uv; out vec4 o;
uniform sampler2D vid; uniform sampler2D near; uniform sampler2D far; uniform sampler2D matte; uniform sampler2D rough; uniform sampler2D back; uniform sampler2D front; uniform sampler2D glow; uniform sampler2D shade;
uniform vec4 crop; uniform vec4 maskCrop; uniform float expose; uniform float scrim; uniform float depth; uniform float field; uniform float time; uniform float aspect; uniform vec3 accent; uniform float pulse; uniform float dark; uniform float level; uniform vec4 cover; uniform float coverOn; uniform float gain; uniform vec4 coverCrop;
${NOISE}
// A still picture becomes weather: its own colours, folded over themselves and lit from inside.
vec3 flow(vec2 u){
 vec2 p = (u-.5)*vec2(aspect,1.); float t=time*.06;
 vec2 w = vec2(noise(p*1.15+vec2(t,-t*.7)), noise(p*1.15+vec2(-t*.6,t)+9.))-.5;
 vec2 w2 = vec2(noise(p*1.9+w*2.6-t*.8+3.), noise(p*1.9+w*2.6+t*.6+17.))-.5;
 vec2 s = .5+(u-.5)*.62+w*.62+w2*.34;
 vec3 c = texture(far, abs(1.-abs(1.-clamp(s,-.95,1.95)))).rgb;
 vec3 d = texture(far, clamp(vec2(.5)+(vec2(1.-s.y,s.x)-.5)*.8,.03,.97)).rgb;
 c = mix(c, d, smoothstep(.35,.75,noise(p*1.4-t+w*2.+5.)));
 float l = luma(c); float chroma = max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));
 c = max(vec3(0.), mix(vec3(l), c, 1.75+2.1*exp(-chroma*6.)));     // pale covers get their colour drawn out
 c *= gain;
 // two slow lamps in the song's own colour
 vec2 a1 = vec2(sin(t*1.7)*.62*aspect*.5, cos(t*1.25)*.36), a2 = vec2(cos(t*1.1+2.)*.7*aspect*.5, sin(t*1.5+1.)*.42);
 float g1 = exp(-dot(p-a1,p-a1)*3.2), g2 = exp(-dot(p-a2,p-a2)*4.6);
 c = mix(c, c*accent*1.9, (g1+g2)*.35);
 c += accent*accent*(g1*.46+g2*.30)*(1.+.35*pulse+.4*level);
 float fold = noise(p*2.1+w*4.+w2*3.+t); c *= .52+.78*smoothstep(.15,.85,fold);
 c = c*c*(3.-2.*min(c,1.))*.55+c*.55; return c/(1.+c*.4); }
void main(){
 vec2 u = crop.xy+uv*crop.zw;
 vec3 v = texture(vid,u).rgb;
 v = mix(v, v*v*(3.-2.*v), .22*field);
 vec3 plain = v;
 if(field>0.) { vec3 f = flow(uv); v = mix(v, f, field); }
 v *= expose;
 float sh = texture(shade, uv).a;
 float sc = scrim*smoothstep(0.,.42,sh);
 vec3 bg = dark>.5 ? mix(v, vec3(1.)-(1.-v)*.72, sc*.55) : v*(1.-sc);
 if(coverOn>.001){ // the sleeve itself, standing in that light
  vec2 q=(uv-cover.xy)/cover.zw; vec2 r=max(abs(q-.5)-.5,0.)*cover.zw*vec2(aspect,1.); float d=length(r-vec2(0.,0.));
  vec2 sq=(uv-cover.xy+vec2(0.,cover.w*.05))/cover.zw; float sd=length(max(abs(sq-.5)-.46,0.)*cover.zw*vec2(aspect,1.));
  bg *= 1.-.62*coverOn*exp(-sd*sd*220.);
  bg += accent*.10*coverOn*exp(-d*3.4);
  float in_ = step(0.,q.x)*step(q.x,1.)*step(0.,q.y)*step(q.y,1.);
  if(in_>0.){ vec3 cv=texture(vid, coverCrop.xy+q*coverCrop.zw).rgb; float gl=smoothstep(.42,.0,abs(q.x-q.y*.5-.2-.55*sin(time*.21)));
   vec2 e=min(q,1.-q)*cover.zw*vec2(aspect,1.); float rim=smoothstep(.0035,0.,min(e.x,e.y));
   bg=mix(bg, cv*(.97+.13*gl)+.03*gl+rim*.10, coverOn); }
 }
 vec4 b = texture(back, uv);
 float m = depth>0. ? texture(matte, uv).r*depth : 0.;
 float r = depth>0. ? texture(rough, maskCrop.xy+uv*maskCrop.zw+vec2(-.010,.014)).a*depth : 0.;
 vec3 words = b.rgb*(1.-.42*r);                 // the person's shadow falls on the letters
 vec3 c = bg*(1.-b.a)+words;
 vec4 g = texture(glow, uv);
 vec3 person = plain*mix(expose,1.,.55);
 person += g.rgb*.10*(1.-smoothstep(.35,1.,r));  // and the letters' light on the person
 c = mix(c, person, m);
 vec4 f = texture(front, uv);
 c = c*(1.-f.a)+f.rgb;
 o = vec4(c,1.); }`;

/** The lens and the film: glow, halation, falloff, grain. */
export const FINISH = `in vec2 uv; out vec4 o; uniform sampler2D scene; uniform sampler2D bloom; uniform float time; uniform vec2 res; uniform float pulse; uniform float grain; uniform float bars; uniform float fade; uniform sampler2D raw; uniform vec4 crop; uniform float own; // own: how much of the picture is ours; a film is left as it was graded
${NOISE}
void main(){
 vec2 d = uv-.5; float r2 = dot(d,d);
 float ca = (.0009+.0016*pulse)*r2*4.*own;
 vec3 c = vec3(texture(scene,uv+d*ca).r, texture(scene,uv).g, texture(scene,uv-d*ca).b);
 vec3 b = texture(bloom,uv).rgb; vec3 hot = max(b-.42,0.);
 c += hot*vec3(.34,.20,.15)*mix(.25,1.,own);                    // light bleeding through film: warm at the edges
 c = c/(1.+max(c-1.,0.));                         // highlights roll off, they don't clip
 c *= 1.-r2*.55*own;
 float l = luma(c); float n = hash(floor(gl_FragCoord.xy/1.4)+fract(time*vec2(7.13,3.71))*511.)-.5;
 c += n*grain*mix(.09,.03,smoothstep(0.,.9,l))*mix(.22,1.,own);
 if(bars>0.){ float k=step(bars,uv.y)*step(uv.y,1.-bars); c*=k; }
 if(fade<1.) c = mix(texture(raw, crop.xy+uv*crop.zw).rgb, c, fade);
 c += (hash(gl_FragCoord.xy+3.)-.5)/255.;
 o = vec4(c,1.); }`;
