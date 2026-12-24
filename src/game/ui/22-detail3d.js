/* ---------- panes, panels and seams on what is built of plain solids ----------
   Stations, terminals, halls, towers and landmarks are put together from boxes and drums of one colour each. This draws on them,
   in the material itself, what such surfaces have in life: glass becomes a curtain wall, with frames, panes that each reflect a
   little differently and, at night, some that are lit; pale walls show the joints between their panels and a trace of rain. What a surface is follows from its colour; painted things (doors, signs, awnings) are left alone. Not one more corner
   to draw, no picture to read, and where a pane is smaller than a pixel nothing at all. */
function w3dDetail(m){ const prev=m.onBeforeCompile, key=m.customProgramCacheKey();
  m.onBeforeCompile=(sh,R)=>{ if(prev) prev.call(m,sh,R); sh.uniforms.uNight=W3D_NIGHT;
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vDtP;\nvarying vec3 vDtN;').replace('#include <begin_vertex>','#include <begin_vertex>\n\tvDtP = position; vDtN = normal;');
    let f=sh.fragmentShader; if(!f.includes('uniform float uNight;')) f=f.replace('#include <common>','#include <common>\nuniform float uNight;');
    f=f.replace('#include <common>',`#include <common>
varying vec3 vDtP; varying vec3 vDtN;
float dtH(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float dtL(float x,float w,float a){ float d=abs(fract(x-0.5)-0.5); return (1.0-smoothstep(w,w+a,d))*min(1.0,(2.0*w+a)/(a+0.0001)); }      /* a line at every whole number, never thinner than a pixel */`)
    .replace('#include <color_fragment>',`#include <color_fragment>
    float dtGl=0.0, dtLit=0.0;
    { vec3 c=diffuseColor.rgb, n=normalize(vDtN), ex=dFdx(vViewPosition), ey=dFdy(vViewPosition); float px=sqrt(max(dot(ex,ex),dot(ey,ey))); vec3 nx=fwidth(n); float bend=smoothstep(0.6,1.6,(nx.x+nx.y+nx.z)/max(px,1e-6));
      float mx=max(c.r,max(c.g,c.b)), sat=(mx-min(c.r,min(c.g,c.b)))/max(mx,0.01), up=smoothstep(0.6,0.8,abs(n.y)), glass=step(c.r*1.28,c.b)*step(c.r,c.g*1.02)*(1.0-smoothstep(0.62,0.8,sat))*step(0.02,mx)*(1.0-up), plain=(1.0-glass)*(1.0-smoothstep(0.22,0.42,sat))*smoothstep(0.10,0.24,mx);
      vec2 tg=normalize(vec2(-n.z,n.x)+vec2(1e-5,0.0)); vec2 q=vec2(dot(vDtP.xz,tg),vDtP.y);
      if(glass>0.5){ vec2 g=q/vec2(0.0125,0.0144), w=vec2(px)/vec2(0.0125,0.0144); float fd=1.0-smoothstep(0.3,0.75,max(w.x,w.y)); vec2 id=floor(g); if(bend>0.5) id.x=0.0; float h=dtH(id), fr=max(dtL(g.x,0.035,w.x)*(1.0-bend),dtL(g.y,0.05,w.y));
        diffuseColor.rgb=mix(c,mix(c*(0.72+0.62*h),mix(vec3(0.62,0.65,0.68),c,0.35),fr*0.85),fd); dtGl=1.0-fr*fd; dtLit=mix(0.4,step(0.52,dtH(id+7.3))*(0.55+0.45*h)*(1.0-fr),fd); }
      else if(plain>0.05&&up<0.5){ vec2 s=vec2(0.036,0.0288), g=q/s, w=vec2(px)/s; float fd=(1.0-smoothstep(0.25,0.6,max(w.x,w.y)))*plain; vec2 id=floor(g); if(bend>0.5) id.x=0.0; float se=max(dtL(g.x,0.012,w.x)*(1.0-bend),dtL(g.y,0.014,w.y));
        diffuseColor.rgb*=1.0+fd*((dtH(id)-0.5)*mix(0.085,0.02,bend)-se*mix(0.26,0.13,bend)-(1.0-bend)*0.05*dtH(vec2(floor(q.x*600.0),id.y))*smoothstep(0.0012,0.0004,px)*fract(-g.y)); } }`)
    .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n\troughnessFactor=mix(roughnessFactor,0.16,dtGl);')
    .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n\ttotalEmissiveRadiance+=vec3(1.0,0.80,0.52)*dtLit*0.75*smoothstep(0.35,0.9,uNight);');
    sh.fragmentShader=f; };
  m.customProgramCacheKey=()=>'dt1|'+key; return m; }
