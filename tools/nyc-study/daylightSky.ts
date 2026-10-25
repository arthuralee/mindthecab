import { Mesh, MeshBuilder, Scene, ShaderMaterial, Vector3 } from '@babylonjs/core';

/** Art-directed, static angular sky. No image downloads, cube seams or camera parallax. */
export function createDaylightSky(scene: Scene, lightDirection: Vector3) {
  const dome = MeshBuilder.CreateSphere('daylight sky', {
    diameter: 340, segments: 24, sideOrientation: Mesh.BACKSIDE,
  }, scene);
  dome.infiniteDistance = true;
  dome.isPickable = false;
  dome.applyFog = false;
  dome.receiveShadows = false;
  const material = new ShaderMaterial('hazy blue sky with broken cloud', scene, {
    vertexSource: `precision highp float;
      attribute vec3 position;
      uniform mat4 worldViewProjection;
      varying vec3 direction;
      void main() {
        direction = position;
        gl_Position = worldViewProjection * vec4(position, 1.0);
      }`,
    fragmentSource: `precision highp float;
      varying vec3 direction;
      uniform vec3 sunDirection;
      float hash(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }
      float noise(vec3 p) {
        vec3 i = floor(p), f = fract(p);
        f = f*f*(3.0-2.0*f);
        return mix(mix(mix(hash(i), hash(i+vec3(1,0,0)), f.x),
                       mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y),
                   mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x),
                       mix(hash(i+vec3(0,1,1)), hash(i+vec3(1,1,1)), f.x), f.y), f.z);
      }
      float cloudNoise(vec3 p) {
        float n = 0.0, weight = 0.5;
        for (int i=0; i<5; i++) {
          n += noise(p)*weight;
          p = p*2.03 + vec3(17.1, 9.2, 13.7);
          weight *= 0.5;
        }
        return n;
      }
      void main() {
        vec3 d = normalize(direction);
        float height = max(d.y, 0.0);
        vec3 horizon = vec3(0.72, 0.79, 0.81);
        vec3 sky = mix(horizon, vec3(0.25, 0.49, 0.72), pow(height, 0.45));
        float sun = max(dot(d, sunDirection), 0.0);
        sky += vec3(0.18, 0.14, 0.08)*pow(sun, 18.0);
        sky += vec3(0.6, 0.52, 0.38)*pow(sun, 1200.0);
        // Angular 3D noise is continuous around the entire dome, including the poles.
        float n = cloudNoise(d*vec3(6.0, 9.0, 6.0) + vec3(3.1, 8.4, 2.7));
        float cloud = smoothstep(0.43, 0.65, n) * smoothstep(0.01, 0.15, height);
        vec3 cloudColor = mix(vec3(0.73,0.78,0.81), vec3(0.98,0.97,0.94),
                              smoothstep(0.43,0.72,n));
        gl_FragColor = vec4(mix(sky, cloudColor, cloud*0.92), 1.0);
      }`,
  }, { attributes: ['position'], uniforms: ['worldViewProjection', 'sunDirection'] });
  material.setVector3('sunDirection', lightDirection.negate().normalize());
  material.disableDepthWrite = true;
  dome.material = material;
  dome.setEnabled(false);
  return dome;
}
