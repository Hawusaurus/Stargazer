// Moving pictures of things no small telescope can show. The black hole follows light along its real
// curved path (Schwarzschild metric); everything else is an artist's view. All drawn live, no images.
(function (SG) {
  'use strict';
  const TAU = Math.PI * 2, { clamp } = SG;
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  const COMMON = `
precision highp float;
uniform vec2 res; uniform float t; uniform vec2 look;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*noise(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return s;}
vec3 stars(vec2 uv,float n,float cut){vec2 g=uv*n,i=floor(g),f=fract(g)-.5;float h=hash(i);vec2 o=(vec2(hash(i+3.1),hash(i+7.7))-.5)*.7;
 float b=step(cut,h)*smoothstep(.13,.0,length(f-o))*(.35+.65*hash(i+9.2));return b*mix(vec3(.7,.82,1.),vec3(1.,.86,.68),hash(i+5.5));}
`;
  const HOLE = COMMON + `
uniform float disc,jets,warm;
vec3 sky(vec3 d){vec2 uv=vec2(atan(d.z,d.x),asin(clamp(d.y,-1.,1.)));
 vec3 c=stars(uv,16.,.8)+stars(uv+3.,34.,.82)*.7;float m=fbm(uv*2.4+4.);return c+vec3(.10,.09,.16)*m*m*exp(-3.*abs(uv.y-.25*sin(uv.x)))*2.;}
void main(){
 vec2 p=(gl_FragCoord.xy*2.-res)/res.y;
 float inc=look.y,az=look.x+t*.03;
 vec3 ro=15.*vec3(cos(inc)*sin(az),sin(inc),cos(inc)*cos(az));
 vec3 f=normalize(-ro),r=normalize(cross(f,vec3(0,1,0))),u=cross(r,f);
 vec3 v=normalize(f*1.75+p.x*r+p.y*u),x=ro,h=cross(x,v);float h2=dot(h,h);
 vec3 col=vec3(0);float a=1.;bool gone=false;
 for(int i=0;i<190;i++){
  float r2=dot(x,x),q=sqrt(r2);
  if(q<1.){gone=true;break;}
  if(q>17.&&dot(x,v)>0.)break;
  float s=clamp(q*.075,.035,.7);
  v+=-1.5*h2*x/(r2*r2*q)*s;vec3 n=x+v*s;
  if(disc>0.&&x.y*n.y<0.){
   vec3 c=mix(x,n,x.y/(x.y-n.y));float R=length(c.xz);
   if(R>2.5&&R<8.2){
    float w=1.7*pow(R,-1.5),ph=atan(c.z,c.x)-w*t*1.6;
    vec2 sw=vec2(cos(ph),sin(ph));
    float tex=.35+1.0*fbm(sw*2.2+R*1.7)*(.6+.8*noise(vec2(R*7.,2.+sw.x*1.5)));
    float edge=smoothstep(2.5,3.1,R)*smoothstep(8.2,5.2,R);
    float beta=sqrt(.5/(R-1.));vec3 dir=normalize(vec3(c.z,0,-c.x))*-1.;
    float g=sqrt(1.-1.5/R)/(1.+beta*dot(dir,normalize(v)));
    float temp=pow(3./R,.75)*g;
    vec3 hot=mix(vec3(.62,.76,1.),vec3(1.,.72,.38),warm),cool=mix(vec3(.2,.32,.9),vec3(.85,.2,.04),warm);
    vec3 k=mix(cool,hot,clamp(temp*1.1-.15,0.,1.));k=mix(k,vec3(1.),clamp(temp-.95,0.,.75));
    float b=edge*tex*pow(g,3.)*pow(3.2/R,1.3)*2.1;
    col+=a*k*b*disc;a*=1.-clamp(edge*tex*.75,0.,.88);
   }}
  if(jets>0.){float y=abs(n.y),rho=length(n.xz),wd=.16+y*.07;
   col+=a*vec3(.42,.6,1.)*jets*exp(-rho*rho/(wd*wd))*smoothstep(.9,2.2,y)*exp(-y*.11)*(.6+.6*noise(vec2(y*1.6-t*2.4,rho*3.)))*s*.62;}
  x=n;}
 if(!gone)col+=a*sky(normalize(v));
 col=1.-exp(-col*1.35);float vig=smoothstep(1.42,.7,length(p));
 gl_FragColor=vec4(pow(col*vig,vec3(.88)),1.);}
`;
  const NEBULA = COMMON + `
uniform float shape,cavity;uniform vec3 ca,cb;
float cut(vec2 p,vec2 a,vec2 b){return (a.y>p.y)!=(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x?1.:0.;}
float horse(vec2 p){ // outline of the horse's head and neck, looking left
 vec2 a=vec2(.46,-1.3),b=vec2(.36,-.5),c=vec2(.4,-.1),d=vec2(.34,.2),e=vec2(.2,.41),f=vec2(.13,.58),g=vec2(.05,.43),h=vec2(-.1,.37),i=vec2(-.25,.2),j=vec2(-.44,.0),k=vec2(-.5,-.13),l=vec2(-.42,-.22),m=vec2(-.27,-.16),n=vec2(-.11,-.08),o=vec2(-.04,-.24),q=vec2(-.08,-.5),r=vec2(-.24,-1.3);
 float s=cut(p,a,b)+cut(p,b,c)+cut(p,c,d)+cut(p,d,e)+cut(p,e,f)+cut(p,f,g)+cut(p,g,h)+cut(p,h,i)+cut(p,i,j)+cut(p,j,k)+cut(p,k,l)+cut(p,l,m)+cut(p,m,n)+cut(p,n,o)+cut(p,o,q)+cut(p,q,r)+cut(p,r,a);
 return mod(s,2.);}
void main(){
 vec2 p=(gl_FragCoord.xy*2.-res)/res.y;p+=(look-vec2(0.,.25))*.12;float r=length(p),an=atan(p.y,p.x);
 vec2 w=vec2(fbm(p*1.7+t*.018),fbm(p*1.7+5.2-t*.014));
 float n=fbm(p*2.2+w*1.9+t*.01),fine=fbm(p*6.+w*2.6-t*.012),rid=pow(1.-abs(2.*fbm(p*3.2+w*2.2)-1.),7.);
 vec3 c=vec3(0);
 if(shape<.5){float m=smoothstep(1.12,.25,r+.35*(n-.5));if(cavity>.5)m*=smoothstep(.14,.46,r+.22*(n-.5));
  float d=m*smoothstep(.3,.8,n);c=mix(ca,cb,fine)*d*1.5+ca*rid*m*.35;c*=1.-.75*smoothstep(.52,.7,fbm(p*3.+9.))*m;}
 else if(shape<1.5){float R=r*(1.+.12*sin(an*2.+.6));float ring=exp(-pow((R-.56)/.17,2.));float inn=smoothstep(.62,.1,R);
  c=ca*ring*(.4+1.1*fine)*smoothstep(.3,.62,R)*1.3+cb*(ring*.55*smoothstep(.72,.42,R)+inn*.42)*(.6+.7*n);c+=ca*.22*exp(-pow((R-.86)/.12,2.))*n;}
 else if(shape<2.5){float R=r*(1.+.2*(n-.5))*(1.+.12*cos(2.*an-1.));float body=smoothstep(.86,.4,R);
  c=cb*body*(.18+.5*n)*.9+ca*rid*smoothstep(.95,.6,R)*(.6+.8*smoothstep(.2,.7,R))*1.7;}
 else if(shape<3.5){for(int i=0;i<3;i++){float k=float(i),a2=an+k*1.1+.3,R=r*(1.+(.34-.1*k)*cos(2.*a2));float q=.2+k*.17;
   c+=mix(cb,ca,k*.5)*exp(-pow((R-q)/(.035+.012*k),2.))*(.45+.9*fine);}
  c+=cb*smoothstep(.42,.0,r)*.45*(.5+n);c+=ca*.3*smoothstep(1.,.5,r)*rid;}
 else if(shape<4.5){float gl=smoothstep(-.9,.5,p.y+.2*n)*(.35+.6*n);c=mix(ca,cb,fine)*gl*(.8+.5*fbm(vec2(p.x*9.,p.y*1.3)));
  vec2 q=p+.045*(w-.5)*2.+.03*(fbm(p*9.)-.5);float dk=horse(q)*.5+horse(q+vec2(.016,.0))*.25+horse(q+vec2(.0,.016))*.25;
  dk=max(dk,smoothstep(-.42,-.58,p.y+.22*(n-.5)));c=mix(c,vec3(.035,.018,.022)+ca*.07*fine,dk*.96);}
 else if(shape<5.5){float bg=smoothstep(1.3,.1,length(p-vec2(.2,.5)));c=cb*bg*(.35+.75*n)*.95;float d=0.,lit=0.;
  for(int i=0;i<3;i++){float k=float(i);float cx=-.5+k*.46+.07*sin(p.y*3.+k*2.)+.12*(w.x-.5),top=.62-k*.27+.1*(n-.5),wd=.12+.02*sin(p.y*5.+k)+.07*(fbm(p*4.+k)-.5)+.13*smoothstep(.2,-1.1,p.y);
   float m=smoothstep(wd+.03,wd-.03,abs(p.x-cx))*smoothstep(top+.04,top-.04,p.y);d=max(d,m);lit=max(lit,m*smoothstep(.35,.0,top-p.y)+m*smoothstep(wd-.07,wd,abs(p.x-cx))*.55);}
  c=mix(c,ca*(.10+.28*fine),d)+ca*lit*(.35+.8*fine);}
 else{float s=0.;for(int i=0;i<4;i++){float k=float(i);float y=p.x*.9+.32*sin(p.y*2.+k*.7)+.18*(fbm(p*2.+k*3.+t*.01)-.5)*2.+(k-1.5)*.13;s+=exp(-pow(y/(.018+.02*n),2.))*(.4+.8*fine)*(1.-.12*k);}
  float e=smoothstep(1.2,.2,abs(p.y));c=mix(cb,ca,smoothstep(-.25,.25,p.x*.9+.32*sin(p.y*2.)+.3*(n-.5)))*(s*e*1.1+.16*n*exp(-p.x*p.x*5.));}
 vec3 st=stars(p+2.,9.,.86)+stars(p+5.,19.,.84)*.7+stars(p,34.,.86)*.5;
 c+=st*(1.-clamp(dot(c,vec3(.25)),0.,.6));
 if(shape>.5&&shape<3.6&&shape!=2.)c+=vec3(.85,.93,1.)*smoothstep(.022,.0,r)*1.4;
 c=1.-exp(-c*1.7);gl_FragColor=vec4(c*smoothstep(1.4,.75,r),1.);}
`;

  function shaderArt(canvas, frag, uniforms) {
    const gl = canvas.getContext('webgl', { antialias: false, powerPreference: 'low-power' });
    if (!gl || !gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT)?.precision) return null;
    const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : (console.warn(gl.getShaderInfoLog(s)), null); };
    const v = make(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'), f = make(gl.FRAGMENT_SHADER, frag);
    if (!v || !f) return null;
    const pr = gl.createProgram();
    gl.attachShader(pr, v); gl.attachShader(pr, f); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(pr, 'p');
    gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    const U = (n) => gl.getUniformLocation(pr, n);
    for (const [k, x] of Object.entries(uniforms)) Array.isArray(x) ? gl.uniform3fv(U(k), x) : gl.uniform1f(U(k), x);
    const ut = U('t'), ul = U('look'), ur = U('res');
    const size = (px) => { canvas.width = canvas.height = px; gl.viewport(0, 0, px, px); gl.uniform2f(ur, px, px); };
    size(canvas.width);
    return { size, frame: (t, look) => { gl.uniform1f(ut, t); gl.uniform2f(ul, look[0], look[1]); gl.drawArrays(gl.TRIANGLES, 0, 3); }, end: () => gl.getExtension('WEBGL_lose_context')?.loseContext() };
  }

  // ---------- flat drawings ----------
  const seeded = (n) => { let s = n; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 | 0) >>> 0) / 4294967296; };
  function backdrop(g, W, seed = 7) {
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    g.fillStyle = '#04060d'; g.fillRect(0, 0, W, W);
    const r = seeded(seed);
    for (let i = 0; i < 130; i++) { g.globalAlpha = 0.15 + r() * 0.6; g.fillStyle = r() < 0.25 ? '#ffd9b0' : '#cfdcff'; const z = W * (0.0012 + r() * 0.0026); g.fillRect(r() * W, r() * W, z, z); }
    g.globalAlpha = 1;
  }
  const orb = (g, x, y, r, inner, outer, spread = 3) => {
    const k = g.createRadialGradient(x, y, 0, x, y, r * spread);
    k.addColorStop(0, '#ffffff'); k.addColorStop(0.7 / spread, inner); k.addColorStop(1 / spread, SG.rgba(outer, 0.75)); k.addColorStop(1.5 / spread, SG.rgba(outer, 0.22)); k.addColorStop(1, SG.rgba(outer, 0));
    g.fillStyle = k; g.fillRect(x - r * spread, y - r * spread, 2 * r * spread, 2 * r * spread);
  };

  /** A spinning magnet. The beam sweeps right across us once per turn, which is why we see pulses. */
  function spinner(g, W, t, o) {
    backdrop(g, W, o.seed || 11);
    const c = W / 2, tilt = 0.9, al = 0.9, ph = TAU * t * o.rate;
    const cs = Math.cos(ph), sn = Math.sin(ph);
    // Spin axis leans towards us by `tilt`; the magnetic axis is `al` away from it.
    const spin = (x, y, z) => { const X = x * cs + z * sn, Z = -x * sn + z * cs; return [X, y * Math.sin(tilt) - Z * Math.cos(tilt), y * Math.cos(tilt) + Z * Math.sin(tilt)]; };
    const mag = (x, y, z) => spin(x, y * Math.cos(al) - z * Math.sin(al), y * Math.sin(al) + z * Math.cos(al));
    const R = W * 0.035 * (o.big || 1);
    g.globalCompositeOperation = 'lighter';
    if (o.nebula) for (let i = 0; i < 3; i++) { const q = g.createRadialGradient(c, c, 0, c, c, W * (0.5 - i * 0.1)); q.addColorStop(0, `rgba(${[90, 60, 150][i]},${[120, 160, 90][i]},255,.14)`); q.addColorStop(0.7, 'rgba(255,110,70,.07)'); q.addColorStop(1, 'rgba(255,110,70,0)'); g.fillStyle = q; g.fillRect(0, 0, W, W); }
    // Field lines of a bar magnet: r = L sin²θ
    g.lineWidth = W * (o.field > 1 ? 0.0036 : 0.0022);
    for (const L of o.field > 1 ? [2.6, 4.2, 6.4, 9.2] : [3.2, 6, 9.6]) for (let k = 0; k < (o.field > 1 ? 12 : 8); k++) {
      const a = (k / (o.field > 1 ? 12 : 8)) * TAU;
      g.beginPath(); let zsum = 0;
      for (let i = 0; i <= 26; i++) {
        const th = 0.12 + ((Math.PI - 0.24) * i) / 26, q = L * Math.sin(th) ** 2, tw = a + (o.twist || 0) * Math.cos(th);
        const p = mag(q * Math.sin(th) * Math.cos(tw), q * Math.cos(th), q * Math.sin(th) * Math.sin(tw));
        zsum += p[2]; const X = c + p[0] * R, Y = c - p[1] * R; i ? g.lineTo(X, Y) : g.moveTo(X, Y);
      }
      g.strokeStyle = SG.rgba(o.line, clamp(0.2 + zsum / 26 / L * 0.3, 0.07, 0.6) * (o.field > 1 ? 1.15 : 0.8)); g.stroke();
    }
    // Beams
    if (o.beam) for (const s of [1, -1]) {
      const d = mag(0, s, 0), len = W * 0.75, x = d[0] * len, y = -d[1] * len, face = Math.max(0, d[2]);
      const l = Math.hypot(x, y) || 1, nx = -y / l, ny = x / l, w = W * (0.05 + 0.13 * face);
      const k = g.createLinearGradient(c, c, c + x, c + y);
      k.addColorStop(0, SG.rgba(o.beamCol, 0.85)); k.addColorStop(0.25, SG.rgba(o.beamCol, 0.3)); k.addColorStop(1, SG.rgba(o.beamCol, 0));
      for (const [m, al2] of [[1, 0.4], [0.45, 0.7]]) { g.globalAlpha = al2 * o.beam; g.fillStyle = k; g.beginPath(); g.moveTo(c, c); g.lineTo(c + x + nx * w * m, c + y + ny * w * m); g.lineTo(c + x - nx * w * m, c + y - ny * w * m); g.fill(); }
      g.globalAlpha = 1;
      const flash = Math.max(0, (d[2] - 0.93) / 0.07) ** 1.5 * o.beam;
      if (flash > 0.01) { const q = g.createRadialGradient(c, c, 0, c, c, W * 0.55); q.addColorStop(0, `rgba(255,255,255,${0.95 * flash})`); q.addColorStop(0.12, SG.rgba(o.beamCol, 0.7 * flash)); q.addColorStop(1, SG.rgba(o.beamCol, 0)); g.fillStyle = q; g.fillRect(0, 0, W, W); }
    }
    orb(g, c, c, R, '#eaf3ff', o.star || '#8fb8ff', 3.4);
    g.globalCompositeOperation = 'source-over';
  }

  function orbits(g, W, t, list, k0 = 0.1, front = false) {
    const max = list[list.length - 1][0], c = W / 2;
    list.forEach(([days, size], i) => {
      const a = W * (list.length === 1 ? 0.26 : k0 + (0.44 - k0) * (days / max) ** (2 / 3)), sq = 0.36, w = (t * TAU * 1.1) / days * Math.min(1.51 * 2.2, list[0][0]) + i * 1.9;
      if (!front) { g.strokeStyle = 'rgba(150,175,225,.28)'; g.lineWidth = W * 0.002; g.beginPath(); g.ellipse(c, c, a, a * sq, -0.12, 0, TAU); g.stroke(); }
      if ((Math.sin(w) > 0) !== front) return;
      const X = a * Math.cos(w), Y = a * sq * Math.sin(w), x = c + X * Math.cos(-0.12) - Y * Math.sin(-0.12), y = c + X * Math.sin(-0.12) + Y * Math.cos(-0.12), r = W * 0.012 * size * (1 + 0.18 * Math.sin(w));
      const q = g.createRadialGradient(x - (X / a) * r * 0.6, y - Math.sin(w) * r * 0.4, 0, x, y, r * 1.2);
      const col = ['#c9a58a', '#d9c9a8', '#7fb2d8', '#8fc7b8', '#8aa8e0', '#b5bfd6', '#dfe6f2'][i % 7];
      q.addColorStop(0, col); q.addColorStop(1, '#0a0d16'); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    });
  }

  function ripples(g, W, t, strength, speed = 0.16) {
    const c = W / 2; g.lineWidth = W * 0.004;
    for (let i = 0; i < 9; i++) { const q = (t * speed * 3 + i / 9) % 1; g.strokeStyle = `rgba(130,175,255,${(1 - q) * 0.4 * strength})`; g.beginPath(); g.ellipse(c, c, q * W * 0.62, q * W * 0.3, 0, 0, TAU); g.stroke(); }
  }

  /** Gas falling from a big star onto a small dense one. */
  function feeding(g, W, t, o) {
    backdrop(g, W, 23);
    const x1 = W * 0.27, x2 = W * 0.7, y = W * 0.52;
    g.globalCompositeOperation = 'lighter';
    orb(g, x1, y, W * 0.15, o.big, o.big, 1.9);
    for (let i = 0; i < 620; i++) {
      const rnd = (n) => { const x = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return x - Math.floor(x); };
      const q = (rnd(1) + t * 0.12) % 1, jit = (rnd(2) - 0.5) * W * 0.022;
      let x, yy;
      if (q < 0.4) { const k = q / 0.4; x = x1 + W * 0.13 + (x2 - x1 - W * 0.13 + W * 0.02) * k; yy = y - Math.sin(k * 2.7) * W * 0.05 - k * W * 0.03 + jit * (1 - k * 0.3); }
      else { const k = (q - 0.4) / 0.6, a = -1.5 + k * 21 + rnd(3) * 1.6, rr = W * 0.16 * (1 - k * 0.86); x = x2 + rr * Math.cos(a); yy = y + rr * 0.34 * Math.sin(a); }
      g.fillStyle = q < 0.4 ? SG.rgba(o.big, 0.5) : SG.rgba(q < 0.7 ? '#ffb36b' : '#cfe0ff', 0.6);
      const z = W * 0.0045; g.fillRect(x - z / 2, yy - z / 2, z, z);
    }
    const flare = o.flare ? Math.exp(-((t % 9) - 6.2) * 1.5) * (t % 9 > 6.2 ? 1 : 0) : 0;
    orb(g, x2, y, W * (0.017 + 0.05 * flare), '#ffffff', '#a9c8ff', 5);
    if (flare > 0.01) { const q = g.createRadialGradient(x2, y, 0, x2, y, W * 0.9); q.addColorStop(0, `rgba(255,250,235,${flare})`); q.addColorStop(0.3, `rgba(255,190,130,${flare * 0.5})`); q.addColorStop(1, 'rgba(255,150,90,0)'); g.fillStyle = q; g.fillRect(0, 0, W, W); }
    g.globalCompositeOperation = 'source-over';
  }

  function merger(g, W, t, merge) {
    backdrop(g, W, 31);
    const c = W / 2, T = 11, q = merge ? (t % T) / T : 0.15;
    g.globalCompositeOperation = 'lighter';
    const hit = 0.68;
    if (q < hit) {
      const k = 1 - q / hit, sep = merge ? W * 0.2 * k ** 0.4 : W * 0.17, w = merge ? -9 * (k ** 0.62) * 6 : t * 1.7;
      ripples(g, W, t, merge ? 0.5 + (1 - k) : 0.6, merge ? 0.1 + 0.12 * (1 - k) : 0.1);
      for (const s of [1, -1]) orb(g, c + s * sep * Math.cos(w), c + s * sep * 0.42 * Math.sin(w), W * 0.022, '#eef5ff', s > 0 ? '#8fb8ff' : '#b7a6ff', 3.6);
    } else {
      const k = (q - hit) / (1 - hit), f = Math.exp(-k * 7);
      const e = g.createRadialGradient(c, c, 0, c, c, W * (0.1 + k * 0.55));
      e.addColorStop(0, `rgba(255,255,255,${0.25 * (1 - k) + f})`); e.addColorStop(0.35, `rgba(255,205,110,${0.75 * (1 - k)})`); e.addColorStop(0.75, `rgba(200,80,120,${0.35 * (1 - k)})`); e.addColorStop(1, 'rgba(90,60,200,0)');
      g.fillStyle = e; g.fillRect(0, 0, W, W);
      const r = seeded(5); for (let i = 0; i < 160; i++) { const a = r() * TAU, d = W * 0.6 * k ** 0.7 * (0.25 + r() * 0.75); g.fillStyle = `rgba(255,214,120,${(1 - k) * (0.3 + r() * 0.7)})`; const z = W * 0.006; g.fillRect(c + d * Math.cos(a), c + d * Math.sin(a), z, z); }
      ripples(g, W, t, 1 - k, 0.2);
    }
    g.globalCompositeOperation = 'source-over';
  }

  function voyager(g, W, t) {
    backdrop(g, W, 41);
    const ex = W * 0.13, ey = W * 0.85, vx = W * 0.62, vy = W * 0.38;
    orb(g, ex, ey, W * 0.006, '#bcd8ff', '#6fa8ff', 6);
    g.fillStyle = '#aebdd6'; g.font = `${W * 0.034}px "Atkinson Hyperlegible", sans-serif`; g.fillText('home', ex + W * 0.03, ey + W * 0.012);
    g.save(); g.translate(vx, vy); g.rotate(Math.atan2(ey - vy, ex - vx));
    for (let i = 0; i < 4; i++) { const q = (t * 0.16 + i / 4) % 1; g.strokeStyle = `rgba(255,207,122,${0.75 * (1 - q)})`; g.lineWidth = W * 0.005; g.beginPath(); g.arc(W * 0.04, 0, W * (0.05 + q * 0.55), -0.16, 0.16); g.stroke(); }
    g.rotate(Math.sin(t * 0.3) * 0.03);
    g.strokeStyle = '#9fb0cc'; g.lineWidth = W * 0.006;
    g.beginPath(); g.moveTo(-W * 0.05, 0); g.lineTo(-W * 0.13, -W * 0.27); g.moveTo(-W * 0.05, 0); g.lineTo(-W * 0.09, W * 0.16); g.moveTo(-W * 0.05, 0); g.lineTo(-W * 0.2, W * 0.1); g.stroke();
    g.fillStyle = '#c3a45a'; g.fillRect(-W * 0.085, -W * 0.045, W * 0.045, W * 0.09);
    g.fillStyle = '#ffd97a'; g.beginPath(); g.arc(-W * 0.063, 0, W * 0.017, 0, TAU); g.fill();
    g.fillStyle = '#e9eef8'; g.beginPath(); g.ellipse(-W * 0.012, 0, W * 0.032, W * 0.115, 0, 0, TAU); g.fill();
    g.fillStyle = '#aab6cc'; g.beginPath(); g.ellipse(0, 0, W * 0.018, W * 0.09, 0, 0, TAU); g.fill();
    g.strokeStyle = '#e9eef8'; g.lineWidth = W * 0.004; g.beginPath(); g.moveTo(0, -W * 0.06); g.lineTo(W * 0.045, 0); g.lineTo(0, W * 0.06); g.stroke();
    g.restore();
  }

  function wow(g, W, t) {
    g.fillStyle = '#efe9d8'; g.fillRect(0, 0, W, W);
    for (let i = 0; i < 12; i += 2) { g.fillStyle = '#dfe9da'; g.fillRect(0, (i * W) / 12, W, W / 12); }
    const s = W * 0.047, r = seeded(77); g.font = `${s}px ui-monospace, Consolas, monospace`; g.textAlign = 'center';
    const shown = (t * 7) % 46;
    for (let row = 0; row < 19; row++) for (let col = 0; col < 17; col++) {
      const x = W * 0.1 + col * s, y = W * 0.09 + row * s, sig = col === 5 && row >= 6 && row < 12 ? '6EQUJ5'[row - 6] : null, q = r();
      if (row > shown) continue;
      g.fillStyle = '#3a3a44'; const ch = sig || (q < 0.24 ? '1' : q < 0.31 ? '2' : q < 0.33 ? '3' : ''); if (ch) g.fillText(ch, x, y);
    }
    const k = clamp((shown - 20) / 5, 0, 1);
    g.strokeStyle = '#c8322b'; g.lineWidth = W * 0.007; g.lineCap = 'round';
    g.beginPath(); g.ellipse(W * 0.1 + 5 * s, W * 0.09 + 8.2 * s, s * 0.95, s * 3.6, 0.03, -1.4, -1.4 + TAU * 1.03 * k); if (k > 0) g.stroke();
    if (shown > 26) { g.save(); g.translate(W * 0.56, W * 0.5); g.rotate(-0.12); g.fillStyle = '#c8322b'; g.font = `italic 700 ${W * 0.19}px "Segoe Print", "Bradley Hand", "Comic Sans MS", cursive`; g.fillText('Wow!', W * 0.12, 0); g.restore(); }
    g.textAlign = 'left';
  }

  function deepField(g, W, t) {
    g.fillStyle = '#04050a'; g.fillRect(0, 0, W, W);
    const n = 240, r = seeded(99);
    for (let i = 0; i < n; i++) {
      const a = r() * TAU, d0 = Math.sqrt(r()), kind = r(), big = r(), ang = r() * 3, hue = r();
      const z = ((i / n) + t * 0.022) % 1, k = 0.25 + z ** 2 * 2.6, x = W / 2 + Math.cos(a) * d0 * k * W * 0.6, y = W / 2 + Math.sin(a) * d0 * k * W * 0.6, s = W * (0.004 + 0.019 * big ** 3) * (0.4 + z * 2.2);
      const col = hue < 0.4 ? '#ffc58a' : hue < 0.7 ? '#a9c6ff' : hue < 0.85 ? '#ff9a7a' : '#fff2da', al = Math.min(1, z * 5) * Math.min(1, (1 - z) * 5);
      g.save(); g.translate(x, y); g.rotate(ang); g.scale(1, kind < 0.6 ? 0.36 : 0.85); g.globalAlpha = al * 0.95;
      const q = g.createRadialGradient(0, 0, 0, 0, 0, s * 2); q.addColorStop(0, '#fffaf0'); q.addColorStop(0.2, SG.rgba(col, 0.85)); q.addColorStop(1, SG.rgba(col, 0)); g.fillStyle = q; g.beginPath(); g.arc(0, 0, s * 2, 0, TAU); g.fill(); g.restore();
    }
    g.globalAlpha = 1;
  }

  const CAPTION = {
    hole: 'Calculated live: light really bends around a black hole like this. Drag to fly around it.',
    nebula: 'An artist’s view. Cameras that collect light for hours bring out colours like these. Our eyes cannot.',
    pulsar: 'An artist’s view. Each time a beam sweeps over us, we get a pulse.', magnetar: 'An artist’s view of the tangled magnetic field, with a starquake now and then.',
    neutron: 'An artist’s view.', feeding: 'An artist’s view.', planets: 'The planets move at their true speeds compared with each other. Sizes are not to scale.', nova: 'An artist’s view: gas piles up on the small star until it blows.',
    merger: 'An artist’s view. The rings are ripples in space.', voyager: 'An artist’s view, not to scale.', wow: 'Redrawn from the printout. The letters show how strong the signal was.', field: 'An artist’s view of flying through the picture.',
  };

  /** Starts the moving picture for an object. Returns { canvas, caption, stop }. */
  SG.deepArt = (t) => {
    const canvas = document.createElement('canvas');
    const W = (canvas.width = canvas.height = t.deep === 'hole' ? 440 : t.deep === 'nebula' ? 520 : 680);
    canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', `Moving picture: ${t.name}`);
    const a = t.art || {}, look = t.deep === 'hole' ? [0.4, 0.17] : [0, 0.25];
    let paint = null, end = () => {}, shrink = null, caption = CAPTION[t.deep];
    if (t.deep === 'hole' || t.deep === 'nebula') {
      const s = t.deep === 'hole' ? shaderArt(canvas, HOLE, { disc: a.disc ?? 1, jets: a.jets || 0, warm: a.warm ?? 0.7 }) : shaderArt(canvas, NEBULA, { shape: a.shape, cavity: a.hole || 0, ca: a.a, cb: a.b });
      if (!s) return null;
      paint = (time) => s.frame(time, look); end = s.end; shrink = s.size;
      let from = null;
      canvas.style.touchAction = 'pan-y'; canvas.style.cursor = 'grab';
      canvas.addEventListener('pointerdown', (e) => { from = [e.clientX, e.clientY, ...look]; canvas.setPointerCapture(e.pointerId); });
      canvas.addEventListener('pointermove', (e) => { if (!from) return; look[0] = from[2] - (e.clientX - from[0]) * 0.008; look[1] = clamp(from[3] + (e.clientY - from[1]) * 0.006, -1.45, 1.45); if (Math.abs(look[1]) < 0.02) look[1] = 0.02; if (still()) paint(8); });
      canvas.addEventListener('pointerup', () => { from = null; }); canvas.addEventListener('pointercancel', () => { from = null; });
    } else {
      const g = canvas.getContext('2d');
      const shownRate = t.hz ? Math.min(t.hz, 0.45) : 0.12;
      if (t.hz > 0.5 && t.deep === 'pulsar') caption += ` Slowed down ${t.hz / shownRate < 10 ? (t.hz / shownRate).toFixed(1) : Math.round(t.hz / shownRate).toLocaleString('en-GB')} times so you can see it.`;
      const flat = {
        pulsar: (s) => { spinner(g, W, s, { rate: shownRate, beam: 1, beamCol: '#9cc4ff', line: '#7fa8ff', field: 1, nebula: a.nebula }); if (a.planets) { orbits(g, W, s, a.planets, 0.2); orbits(g, W, s, a.planets, 0.2, true); } },
        neutron: (s) => spinner(g, W, s, { rate: 0.14, beam: 0, line: '#5f7fc0', field: 1, big: 1.8 }),
        magnetar: (s) => {
          spinner(g, W, s, { rate: Math.max(0.12, shownRate * 0.6), beam: 0.35, beamCol: '#d9a2ff', line: '#c77dff', field: 2, twist: 0.7, star: '#d6a0ff', big: 1.15 });
          const q = (s % 7) - 4.6; // a starquake every few seconds
          if (q > 0) { const f = Math.exp(-q * 2.2); g.globalCompositeOperation = 'lighter'; const e = g.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W * 0.6); e.addColorStop(0, `rgba(255,255,255,${f})`); e.addColorStop(0.2, `rgba(226,150,255,${0.7 * f})`); e.addColorStop(1, 'rgba(120,60,255,0)'); g.fillStyle = e; g.fillRect(0, 0, W, W); g.strokeStyle = `rgba(235,190,255,${0.8 * Math.exp(-q * 1.4)})`; g.lineWidth = W * 0.006; g.beginPath(); g.arc(W / 2, W / 2, q * W * 0.36, 0, TAU); g.stroke(); g.globalCompositeOperation = 'source-over'; }
        },
        feeding: (s) => feeding(g, W, s, { big: '#ffb58a' }), nova: (s) => feeding(g, W, s, { big: '#ff8a5a', flare: true }),
        merger: (s) => merger(g, W, s, a.merge),
        planets: (s) => { backdrop(g, W, 17); orbits(g, W, s, a.planets); g.globalCompositeOperation = 'lighter'; orb(g, W / 2, W / 2, W * (a.planets.length > 1 ? 0.03 : 0.06), a.sun, a.sun, 3); g.globalCompositeOperation = 'source-over'; orbits(g, W, s, a.planets, 0.1, true); },
        voyager: (s) => voyager(g, W, s), wow: (s) => wow(g, W, s), field: (s) => deepField(g, W, s),
      };
      paint = flat[t.deep];
    }
    let id = 0, seen = true, t0 = performance.now(), last = 0, slow = 0, prev = 0;
    const loop = (now) => {
      id = requestAnimationFrame(loop);
      // Slow phone? Draw fewer pixels rather than stutter.
      if (shrink && prev && canvas.width > 200) { slow = now - prev > 55 && now - prev < 400 ? slow + 1 : Math.max(0, slow - 1); if (slow > 14) { slow = 0; shrink(Math.round(canvas.width * 0.72)); } }
      prev = now;
      if (!seen || now - last < 30) return; // about 30 pictures a second is plenty
      last = now; paint((now - t0) / 1000 + 3);
    };
    const io = new IntersectionObserver((e) => { seen = e[e.length - 1].isIntersecting; });
    io.observe(canvas);
    if (still()) requestAnimationFrame(() => paint(8)); else id = requestAnimationFrame(loop);
    return { canvas, caption, stop: () => { cancelAnimationFrame(id); io.disconnect(); end(); } };
  };

  // ---------- sound: one click for every turn, at the true speed ----------
  let audio = null, playing = null;
  SG.stopSound = () => { if (playing) { playing.stop(); playing = null; } };
  SG.playPulse = (hz) => {
    SG.stopSound();
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    audio.resume();
    const sr = audio.sampleRate, turns = Math.max(1, Math.round(hz * 2)), len = Math.round((turns / hz) * sr);
    const buf = audio.createBuffer(1, len, sr), out = buf.getChannelData(0);
    const tone = hz > 60 ? 1400 : hz > 8 ? 320 : 150, fade = hz > 60 ? 1800 : hz > 8 ? 130 : 38, dur = Math.min(1 / hz, 0.2);
    for (let k = 0; k < turns; k++) { const s0 = Math.round((k / hz) * sr); for (let i = 0; i < dur * sr && s0 + i < len; i++) { const s = i / sr; out[s0 + i] += Math.sin(TAU * tone * s) * Math.exp(-s * fade) * Math.min(1, i / 20); } }
    const src = audio.createBufferSource(), vol = audio.createGain();
    src.buffer = buf; src.loop = true; vol.gain.value = hz > 60 ? 0.12 : 0.5;
    src.connect(vol).connect(audio.destination); src.start();
    playing = src;
  };

  // ---------- little badges for lists and the map ----------
  const NEB_COL = (t) => (t.art?.a || [1, 0.5, 0.5]).map((x) => Math.round(x * 255)), NEB_COL2 = (t) => (t.art?.b || [0.5, 0.7, 1]).map((x) => Math.round(x * 255));
  SG.deepGlyph = (g, t, x, y, r) => {
    g.save(); g.translate(x, y); g.lineCap = 'round';
    if (t.deep === 'hole') {
      const k = g.createLinearGradient(-r, 0, r, 0); k.addColorStop(0, '#ffe2ae'); k.addColorStop(1, '#d9591f');
      g.strokeStyle = k; g.fillStyle = '#000'; g.lineWidth = r * 0.24; g.beginPath(); g.arc(0, 0, r * 0.52, 0, TAU); g.fill(); g.stroke();
      g.lineWidth = r * 0.17; g.beginPath(); g.ellipse(0, r * 0.05, r, r * 0.2, 0, 0.12, Math.PI - 0.12); g.stroke();
    } else if (t.deep === 'magnetar') {
      g.strokeStyle = '#d39bff'; g.lineWidth = Math.max(1, r * 0.11);
      for (const s of [0.45, 0.78]) for (const m of [-1, 1]) { g.beginPath(); g.ellipse(m * r * s * 0.62, 0, r * s * 0.6, r * s, 0, 0, TAU); g.stroke(); }
      g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, r * 0.2, 0, TAU); g.fill();
    } else if (['pulsar', 'neutron', 'merger', 'feeding'].includes(t.deep)) {
      if (t.deep === 'pulsar') { g.fillStyle = 'rgba(140,185,255,.75)'; for (const m of [1, -1]) { g.beginPath(); g.moveTo(0, 0); g.lineTo(m * r * 0.95, -m * r * 0.72); g.lineTo(m * r * 0.68, -m * r * 1.0); g.fill(); } }
      if (t.deep === 'feeding') { g.fillStyle = '#ff9a6a'; g.beginPath(); g.arc(-r * 0.5, 0, r * 0.45, 0, TAU); g.fill(); g.translate(r * 0.5, 0); }
      if (t.deep === 'merger') { g.strokeStyle = 'rgba(140,175,255,.8)'; g.lineWidth = r * 0.1; g.beginPath(); g.arc(0, 0, r * 0.85, 0, TAU); g.stroke(); g.fillStyle = '#b7a6ff'; g.beginPath(); g.arc(-r * 0.32, r * 0.1, r * 0.22, 0, TAU); g.fill(); g.translate(r * 0.32, -r * 0.1); }
      g.fillStyle = '#eaf3ff'; g.beginPath(); g.arc(0, 0, r * 0.27, 0, TAU); g.fill();
    } else if (t.deep === 'nebula') {
      const [a, b] = [NEB_COL(t), NEB_COL2(t)];
      for (const [dx, dy, s, c] of [[-0.2, 0.1, 0.8, a], [0.28, -0.18, 0.7, b], [0.1, 0.35, 0.55, a]]) { const k = g.createRadialGradient(dx * r, dy * r, 0, dx * r, dy * r, s * r); k.addColorStop(0, `rgba(${c},.95)`); k.addColorStop(1, `rgba(${c},0)`); g.fillStyle = k; g.beginPath(); g.arc(dx * r, dy * r, s * r, 0, TAU); g.fill(); }
      g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, r * 0.09, 0, TAU); g.fill();
    } else {
      g.fillStyle = '#9ff0c6'; g.beginPath();
      for (let i = 0; i < 8; i++) { const q = i % 2 ? r * 0.3 : r * 0.9, a = (i * TAU) / 8; g[i ? 'lineTo' : 'moveTo'](q * Math.sin(a), -q * Math.cos(a)); }
      g.fill();
    }
    g.restore();
  };
})(window.SG = window.SG || {});
