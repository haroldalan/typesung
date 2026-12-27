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
export const MATTE = `in vec2 uv; out vec4 o; uniform sampler2D mask; uniform sampler2D vid; uniform sampler2D prev; uniform vec2 px; uniform vec2 edge; uniform float carry; uniform vec4 crop; uniform vec4 face[4]; // face: middle and half its size, of heads there are for certain
void main(){
 vec2 u = crop.xy + uv*crop.zw;
 vec3 me = texture(vid, u).rgb; float sum=0., w=0.;
 for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){
  vec2 q = u + vec2(x,y)*px*1.15; float m = texture(mask, vec2(q.x,1.-q.y)).a; vec3 c = texture(vid, q).rgb - me;
  float k = exp(-dot(c,c)*46.) * exp(-float(x*x+y*y)*.16); sum += m*k; w += k; }
 // What the small model only half believes, a patch of hedge above a head, is nobody. The better one means its halves: they are hair.
 float m = smoothstep(edge.x, edge.y, sum/max(w,1e-4));
 // An outline with a hole in it, where a face is known to be, is closed there.
 // (x: what stands in front of the letters. y: the outline as it was found, for the light, where a disc would show.)
 float full = m;
 for(int i=0;i<4;i++) if(face[i].z>0.){ float in_ = 1.-smoothstep(.8,1.,length((u-face[i].xy)/face[i].zw)); if(in_<=0.) continue;
  // A hole has the person round it on nearly every side; the wall beside a cheek has not.
  float round_=0.; for(int k=0;k<12;k++){ float a=float(k)*.5236; vec2 q=u+vec2(cos(a),sin(a))*face[i].zw*(k%2==0?.42:.8); round_ += smoothstep(.3,.6,texture(mask, vec2(q.x,1.-q.y)).a); }
  full = max(full, in_*smoothstep(.5,.68,round_/12.)); }
 // A little of the last outline stills the edge; where somebody has moved, it would be their ghost.
 vec2 now = vec2(full, m), was = texture(prev,uv).rg; o = vec4(mix(now, was, carry*(1.-smoothstep(.12,.4,abs(was-now)))), 0., 1.); }`;

/** Letters, many at a time. Positions in stage pixels, y down. */
export const WORD_VS = `in vec2 a; uniform vec2 stage;
in vec4 i0; // middle x y, half width and height, before it is moved
in vec4 i1; // where it is on the sheet
in vec4 i2; // size, cos and sin of the turn, alpha
in vec4 i3; // colour, heat
in vec4 i4; // where it was while the shutter was open: shift, in half sizes; its size then against now; blur, px
in vec4 i5; // sunk, ink top and bottom in the quad (0..1), px of the sheet per stage px
out vec2 q; out vec2 world; flat out vec4 at; flat out vec4 col; flat out vec4 smear; flat out vec4 cut; flat out vec2 k; flat out vec2 half_;
void main(){ vec2 grow = 1. + abs(i4.xy) + max(0., i4.z-1.) + i4.w*2.2/max(i0.zw, vec2(1.));
 vec2 p = (a*2.-1.)*grow; q = p*.5+.5; vec2 d = p*i0.zw*i2.x; d = vec2(i2.y*d.x-i2.z*d.y, i2.z*d.x+i2.y*d.y); world = i0.xy + d;
 at = i1; col = i3; smear = i4; cut = i5; k = vec2(i2.w, i2.x); half_ = i0.zw;
 gl_Position = vec4(world.x/stage.x*2.-1., 1.-world.y/stage.y*2., 0., 1.); }`;
export const WORD_FS = `in vec2 q; in vec2 world; flat in vec4 at; flat in vec4 col; flat in vec4 smear; flat in vec4 cut; flat in vec2 k; flat in vec2 half_; out vec4 o;
uniform sampler2D sheet;
${NOISE}
float cov(vec2 p, float lod){ if(p.x<0.||p.y<0.||p.x>1.||p.y>1.) return 0.; return textureLod(sheet, at.xy+p*at.zw, lod).r; }
void main(){
 // Rising out of its baseline (sunk > 0) or up through its cap line (< 0), and cut off there.
 vec2 p = q; float tall = cut.z-cut.y; p.y -= cut.x*tall*1.12;
 float clip = cut.x>.002 ? smoothstep(cut.z+tall*.05, cut.z+tall*.02, q.y) : cut.x<-.002 ? smoothstep(cut.y-tall*.05, cut.y-tall*.02, q.y) : 1.;
 float base = max(0., log2(cut.w/max(k.y,.01))); // the sheet is drawn larger than it is shown
 float blur = smear.w, c, n = hash(gl_FragCoord.xy);
 float lod = base + max(0., log2(max(blur*.45,1.)));
 if(abs(smear.x)+abs(smear.y)+abs(smear.z-1.) > .004){ c = 0.; for(int i=0;i<14;i++){ float f=(float(i)+n)/14.; vec2 r = (p-.5)*mix(1.,smear.z,f)+.5+smear.xy*.5*f; c += cov(r, lod+.6); } c /= 14.; }
 else if(blur>.6){ c = 0.; vec2 r = blur/(half_*2.); for(int i=0;i<16;i++){ float f=float(i)+n, w=sqrt((float(i)+.5)/16.)*1.5; c += cov(p+vec2(cos(f*2.39996),sin(f*2.39996))*r*w, lod); } c /= 16.; }
 else c = cov(p, base);
 float al = c*clip*k.x;
 if(al<.002) discard;
 o = vec4(col.rgb*(1.+col.a)*al, al); }`;

/** Puts it together: picture, words, the people in front of them, words in front of everyone. */
export const SCENE = `in vec2 uv; out vec4 o;
uniform sampler2D vid; uniform sampler2D near; uniform sampler2D far; uniform sampler2D matte; uniform sampler2D rough; uniform sampler2D back; uniform sampler2D front; uniform sampler2D glow; uniform sampler2D shade;
uniform vec4 crop; uniform vec4 maskCrop; uniform float expose; uniform float dim; uniform float depth; uniform float lift; uniform float field; uniform float time; uniform float aspect; uniform vec3 accent; uniform float pulse; uniform float level; uniform vec4 cover; uniform float coverOn; uniform float gain; uniform vec4 coverCrop;
uniform vec4 pic; // the picture on the stage, without its black bars: nothing is lit outside it
uniform vec2 px; uniform vec2 softness; // how soft the letters are, behind and in front: px of the stage
uniform float light; // the light around the words, mean, 0..1
uniform float lit; uniform float skin; uniform float air; uniform float shine; uniform float dark; uniform float frame; uniform float drain; // how much of the picture's colour is gone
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
/** Letters as soft as the film they stand in: no film is as sharp as type. */
vec4 word(sampler2D s, vec2 u, float r){ if(r<.05) return texture(s,u); vec2 d = px*r;
 return texture(s,u)*.28 + (texture(s,u+vec2(d.x,0.))+texture(s,u-vec2(d.x,0.))+texture(s,u+vec2(0.,d.y))+texture(s,u-vec2(0.,d.y)))*.12 + (texture(s,u+d*.75)+texture(s,u-d*.75)+texture(s,u+vec2(d.x,-d.y)*.75)+texture(s,u+vec2(-d.x,d.y)*.75))*.06; }
void main(){
 vec2 u = crop.xy+uv*crop.zw;
 float inside = step(0.,u.x)*step(u.x,1.)*step(0.,u.y)*step(u.y,1.);
 vec3 v = texture(vid,u).rgb;
 v = mix(v, v*v*(3.-2.*v), .22*field);
 if(field>0.) v = mix(v, flow(uv), field);
 v = mix(v, vec3(luma(v)), drain);
 vec3 plain = v*max(inside, field);
 v *= max(inside, field);
 vec3 lo = texture(near,uv).rgb, wide = texture(far,uv).rgb; lo = mix(lo, vec3(luma(lo)), drain); wide = mix(wide, vec3(luma(wide)), drain);
 // The light is taken down around the words, over a wide field and not in their shape.
 float sh = smoothstep(0.,.75,texture(shade,uv).a);
 // Half of it everywhere behind the people, so that no shadow is seen to belong to the letters.
 float low = mix(1., mix(1.-dim, 1.+dim*.3, dark), max(.5, sh*(.75+.25*sh)));
 vec3 bg = v*expose*low;
 // People stay in their own light, and come into it and out of it gently.
 vec2 who = depth+lift>0. ? texture(matte, uv).rg*inside : vec2(0.);
 vec3 lone = plain*mix(expose,1.,.75)*mix(low, 1., lift*.7);
 bg = mix(bg, lone, who.y);
 if(coverOn>.001){ // the sleeve itself, standing in that light
  vec2 q=(uv-cover.xy)/cover.zw; vec2 r=max(abs(q-.5)-.5,0.)*cover.zw*vec2(aspect,1.); float d=length(r);
  vec2 sq=(uv-cover.xy+vec2(0.,cover.w*.05))/cover.zw; float sd=length(max(abs(sq-.5)-.46,0.)*cover.zw*vec2(aspect,1.));
  bg *= 1.-.62*coverOn*exp(-sd*sd*220.);
  bg += accent*.10*coverOn*exp(-d*3.4);
  float in_ = step(0.,q.x)*step(q.x,1.)*step(0.,q.y)*step(q.y,1.);
  if(in_>0.){ vec3 cv=texture(vid, coverCrop.xy+q*coverCrop.zw).rgb; float gl=smoothstep(.42,.0,abs(q.x-q.y*.5-.2-.55*sin(time*.21)));
   vec2 e=min(q,1.-q)*cover.zw*vec2(aspect,1.); float rim=smoothstep(.0035,0.,min(e.x,e.y));
   bg=mix(bg, cv*(.97+.13*gl)+.03*gl+rim*.10, coverOn); }
 }
 float m = who.x*depth;
 float r = depth>0. ? texture(rough, maskCrop.xy+uv*maskCrop.zw+vec2(-.008,.012)).a*depth*inside : 0.;
 vec4 b = word(back, uv, softness.x), f = word(front, uv, softness.y), g = texture(glow, uv);
 vec2 on = step(pic.xy,uv)*step(uv,pic.xy+pic.zw); b *= on.x*on.y; f *= on.x*on.y; g *= on.x*on.y;
 // What the scene does to anything in it: its light falls unevenly, and its grain and texture show through.
 float here = luma(wide), fall = clamp((here+.06)/(light+.06), .5, 1.55);
 float tooth = clamp((luma(v)+.04)/(luma(lo)+.04), .55, 1.5);
 float n = hash(floor(gl_FragCoord.xy/1.5)+fract(frame*vec2(.713,.371))*511.)-.5;
 float mat = mix(1., fall, lit)*mix(1., tooth, skin)*(1.+n*.16);
 vec3 haze = wide*(1.-dim*.5);
 vec3 bw = mix(b.rgb*mat, haze*b.a, air), fw = f.rgb*mix(1., fall, lit*.35)*mix(1., tooth, skin*.12)*(1.+n*.12); // in front of people nothing of them shows through
 bw *= 1.-.5*r;                                   // the person's shadow falls on the letters
 // Light from bright places creeps over the letters' edges.
 float edge = b.a*(1.-smoothstep(.35,1.,texture(glow,uv).a)); bw += lo*lo*edge*.35;
 vec3 c = bg*(1.-b.a)+bw;
 // Letters that shine: on the wall behind them, and less on whoever stands in front.
 vec3 halo = g.rgb*shine;
 c += halo*(1.-b.a*.6)*(.35+.65*(1.-c));
 vec3 person = lone;
 person += halo*.22*(1.-smoothstep(.55,1.,r)) + g.rgb*.05*(1.-smoothstep(.35,1.,r));
 person = mix(bg, person, who.y); // where only the letters are held off, the wall behind them is seen as it is
 c = mix(c, person, m);
 c = c*(1.-f.a)+fw;
 o = vec4(c,1.); }`;

/** The lens and the film: glow, halation, falloff, grain. */
export const FINISH = `in vec2 uv; out vec4 o; uniform sampler2D scene; uniform sampler2D bloom; uniform float time; uniform vec2 res; uniform float pulse; uniform float grain; uniform float fade; uniform sampler2D raw; uniform vec4 crop; uniform float own; uniform vec3 punch; uniform vec4 frame; // punch: the picture knocked closer, and aside; frame: the picture without its black bars. own: how much of the picture is ours; a film is left as it was graded
${NOISE}
void main(){
 vec2 d = uv-.5; float r2 = dot(d,d);
 vec2 at = .5+d/(1.+punch.x)+punch.yz; vec2 in_ = step(frame.xy,uv)*step(uv,frame.xy+frame.zw); at = mix(uv, clamp(at, frame.xy, frame.xy+frame.zw), in_.x*in_.y);
 float ca = (.0009+.0016*pulse)*r2*4.*own;
 vec3 c = vec3(texture(scene,at+d*ca).r, texture(scene,at).g, texture(scene,at-d*ca).b);
 vec3 b = texture(bloom,at).rgb; vec3 hot = max(b-.42,0.);
 c += hot*vec3(.34,.20,.15)*mix(.12,1.,own);                    // light bleeding through film: warm at the edges
 c = c/(1.+max(c-1.,0.));                         // highlights roll off, they don't clip
 c *= 1.-r2*.55*own;
 float l = luma(c); float n = hash(floor(gl_FragCoord.xy/1.4)+fract(time*vec2(7.13,3.71))*511.)-.5;
 c += n*grain*mix(.09,.03,smoothstep(0.,.9,l))*mix(.22,1.,own);
 if(fade<1.) { vec2 u = crop.xy+uv*crop.zw; c = mix(texture(raw, u).rgb*step(0.,u.x)*step(u.x,1.)*step(0.,u.y)*step(u.y,1.), c, fade); }
 c += (hash(gl_FragCoord.xy+3.)-.5)/255.;
 o = vec4(c,1.); }`;
