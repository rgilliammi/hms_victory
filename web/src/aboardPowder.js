import * as T from 'three'
import { capacity, discharge, advance } from './powderMotion.js'
import { movePacket } from './sprayMotion.js'

// Single instanced draw for WebGL and the two eyes of an XR view. The
// ship is the fixed frame here, so use the apparent wind at the battery.
// Keep all buffers and the shader cold until the first discharge.
export function aboardPowder({ day, photoGain }) {
  const size = 64,
    bytes = new Uint8Array(2 * size * size)
  let seed = 13039
  for (let i = 0; i < bytes.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    bytes[i] = seed >>> 24
  }
  const noise = new T.DataTexture(bytes, size, size, T.RGFormat)
  noise.wrapT = noise.wrapS = T.RepeatWrapping
  noise.magFilter = T.LinearFilter
  noise.minFilter = T.LinearMipmapLinearFilter
  noise.generateMipmaps = true
  noise.needsUpdate = true
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { grain: { value: noise }, day, photoGain },
    vertexShader: `attribute vec4 bound,fleck;
     varying vec2 p;
     varying vec4 param;
     void main(){
       vec4 eye=modelViewMatrix*vec4(bound.xyz,1.);
       eye.xy+=position.xy*bound.w;
       gl_Position=projectionMatrix*eye;
       param=fleck;
       p=position.xy;
     }`,
    fragmentShader: `uniform sampler2D grain;
     uniform float day,photoGain;
     varying vec4 param;
     varying vec2 p;
     void main(){
       float d=dot(p,p);
       float age=param.z;
       float kind=param.w;
       float amount=param.x;
       vec3 light;
       if(kind<1.5){
         vec2 q=p*.041+vec2(param.y,param.y*.373-age*.009);
         vec2 grainPair=texture2D(grain,q).rg;
         float n=grainPair.r*.44+texture2D(grain,q*2.31).g*.32+texture2D(grain,q*5.93).r*.24;
         float depth=(1.-smoothstep(.22,.98,d+(n-.5)*.88))*(1.-smoothstep(.74,1.,d));
         amount=1.-exp(-amount*depth);
         float shade=.76+.19*p.y+.36*(grainPair.g-.5);
         light=mix(vec3(.066,.083,.12),vec3(.89,.85,.8),day)*shade;
         if(kind>.5) light*=.74;
         light+=vec3(.82,.23,.04)*exp(-age*14.);
       }else{
         float fall=1.-smoothstep(0.,1.,d);
         amount*=fall*fall;
         light=mix(vec3(1.,.21,.018),vec3(1.45,1.07,.74),fall*fall);
       }
       gl_FragColor=vec4(light*photoGain,amount);
       #include <colorspace_fragment>
     }`,
  })
  const geometry = new T.InstancedBufferGeometry(),
    quad = new T.PlaneGeometry(2, 2)
  geometry.setIndex(quad.index)
  geometry.setAttribute('position', quad.attributes.position)
  const sparks = 128
  const channel = () =>
    new T.InstancedBufferAttribute(new Float32Array(4 * (capacity + sparks)), 4).setUsage(T.DynamicDrawUsage)
  const bound = channel(),
    fleck = channel()
  geometry.setAttribute('bound', bound)
  geometry.setAttribute('fleck', fleck)
  geometry.instanceCount = 0
  const mesh = new T.Mesh(geometry, mat)
  mesh.name = 'Gun smoke'
  mesh.renderOrder = 6
  mesh.frustumCulled = false
  mesh.visible = false
  const cloud = [],
    bright = [],
    wind = new T.Vector3(),
    rest = new T.Vector3()
  mesh.shot = (p, d, vent) => {
    discharge(cloud, p, d, rest, wind, vent)
    if (bright.length + 12 > sparks) bright.splice(0, bright.length + 12 - sparks)
    for (let i = 0; i < 12; i++) {
      const fire = i < 3
      const spread = () => (Math.random() - 0.5) * 7
      const v = d.clone().multiplyScalar(fire ? 7 : 5 + Math.random() * 14)
      if (!fire) v.add(new T.Vector3(spread(), spread() + 1, spread()))
      bright.push({
        p: p.clone().addScaledVector(d, fire ? 0.38 + i * 0.55 : 0.22),
        v,
        age: 0,
        life: fire ? 0.164 : 0.31 + Math.random() * 0.31,
        g: fire ? 0 : 9.81,
        size: fire ? 1.17 - i * 0.16 : 0.093,
        grow: fire ? 1.91 : -0.036,
        drag: fire ? 1 : 2.7,
      })
    }
  }
  mesh.step = (dt, air, eye) => {
    if (!bright.length && !cloud.length) return
    wind.set(air.x, 0, air.z)
    advance(cloud, dt)
    for (const b of cloud) b.distance = b.center.distanceToSquared(eye)
    cloud.sort((a, b) => b.distance - a.distance)
    let n = 0
    for (const b of cloud) {
      const p = b.center
      bound.setXYZW(n, p.x, p.y, p.z, b.radius)
      fleck.setXYZW(n++, b.density, b.seed, b.age, b.lock ? 1 : 0)
    }
    let alive = 0
    for (const s of bright) {
      s.age += dt
      if (s.age >= s.life) continue
      movePacket(s, dt)
      bright[alive++] = s
      bound.setXYZW(n, s.p.x, s.p.y, s.p.z, s.size)
      fleck.setXYZW(n++, 1 - s.age / s.life, 0, s.age, 2)
    }
    bright.length = alive
    geometry.instanceCount = n
    mesh.visible = n > 0
    if (n)
      for (const a of [bound, fleck]) {
        a.clearUpdateRanges()
        a.addUpdateRange(0, n * 4)
        a.needsUpdate = true
      }
  }
  return mesh
}
