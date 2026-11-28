/* =========================================================
   visor3d.js — Motor 3D compartido (Three.js)
   Lo usan personajes3d.js y escena3d.js: carga con caché,
   iluminación de estudio, sombras, encuadre y tema claro/oscuro.
========================================================= */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

export { THREE };
export const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const temaOscuro = () => document.documentElement.getAttribute('data-theme') === 'dark';

/* ---------------- Carga con caché ---------------- */
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder); // modelos optimizados con gltf-transform (meshopt)
const cache = new Map();

export function cargarGLTF(url) {
  if (!cache.has(url)) {
    cache.set(url, new Promise((resolve, reject) => {
      loader.load(url, gltf => {
        // Elimina el desplazamiento horizontal del root (root motion)
        // para que la animación quede "en el sitio".
        gltf.animations.forEach(clip => {
          clip.tracks.forEach(t => {
            if (/Hips\.position$/.test(t.name)) {
              const v = t.values, x0 = v[0], z0 = v[2];
              for (let i = 0; i < v.length; i += 3) { v[i] = x0; v[i + 2] = z0; }
            }
          });
        });
        gltf.scene.traverse(o => {
          if (o.isMesh) {
            o.castShadow = true;
            o.receiveShadow = !o.isSkinnedMesh; // escenarios reciben sombra
            o.frustumCulled = false; // mallas con skinning: evita recortes en giros
            const m = o.material;
            if (m && m.map) { m.map.anisotropy = 4; }
          }
        });
        resolve(gltf);
      }, undefined, err => reject(err));
    }));
  }
  return cache.get(url);
}

/* ---------------- Escena base compartida (por visor) ---------------- */
export class Visor {
  constructor(contenedor, { pixelRatioMax = 1.5, sombras = true, sueloSombra = true } = {}) {
    this.contenedor = contenedor;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatioMax));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = sombras;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.domElement.className = 'visor-canvas';
    contenedor.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    // Reflejos suaves de "estudio"
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(this.renderer), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(32, 1, 0.01, 100);

    // Iluminación de estudio de 3 puntos
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x8d84b8, 0.9);
    this.key = new THREE.DirectionalLight(0xffffff, 2.2);
    this.key.position.set(1.6, 3.2, 2.4);
    this.key.castShadow = sombras;
    this.key.shadow.mapSize.set(1024, 1024);
    this.key.shadow.camera.near = 0.5;
    this.key.shadow.camera.far = 10;
    ['left', 'bottom'].forEach(k => (this.key.shadow.camera[k] = -1.5));
    ['right', 'top'].forEach(k => (this.key.shadow.camera[k] = 1.5));
    this.key.shadow.bias = -0.0005;
    this.key.shadow.normalBias = 0.02;
    this.key.shadow.radius = 4;
    this.fill = new THREE.DirectionalLight(0xc9e9ff, 0.7);
    this.fill.position.set(-2.5, 1.5, 1.5);
    this.rim = new THREE.DirectionalLight(0xb9acff, 1.4);
    this.rim.position.set(-1, 2.5, -3);
    this.scene.add(this.hemi, this.key, this.fill, this.rim);

    // Piso que solo recibe sombra (se ve en ambos temas)
    this.suelo = new THREE.Mesh(
      new THREE.CircleGeometry(1.4, 48),
      new THREE.ShadowMaterial({ opacity: 0.28 })
    );
    this.suelo.rotation.x = -Math.PI / 2;
    this.suelo.receiveShadow = true;
    this.suelo.visible = sueloSombra;
    this.scene.add(this.suelo);

    // Pivote: el giro automático rota el personaje, no la cámara
    this.pivote = new THREE.Group();
    this.scene.add(this.pivote);

    this.mixer = null;
    this.modelo = null;
    this.altura = 1;
    this.visible = true;
    this.aplicarTema();

    this.ro = new ResizeObserver(() => this.redimensionar());
    this.ro.observe(contenedor);
    this.redimensionar();
  }

  aplicarTema() {
    const oscuro = temaOscuro();
    this.renderer.toneMappingExposure = oscuro ? 1.15 : 1.0;
    this.hemi.intensity = oscuro ? 1.05 : 0.85;
    this.rim.intensity = oscuro ? 1.9 : 1.2;
    this.suelo.material.opacity = oscuro ? 0.5 : 0.25;
  }

  redimensionar() {
    const w = Math.max(1, this.contenedor.clientWidth);
    const h = Math.max(1, this.contenedor.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.onResize) this.onResize(w, h);
  }

  /**
   * Coloca un modelo en el pivote.
   * opciones.ocultar → nombres de nodos a ocultar (p. ej. ayudas de Blender exportadas)
   * opciones.caja    → { min:[x,y,z], max:[x,y,z] } encuadre manual (ignora objetos sueltos lejanos)
   */
  async ponerModelo(url, opciones = {}) {
    const gltf = await cargarGLTF(url);
    if (this.modelo) {
      this.pivote.remove(this.modelo);
      this.mixer && this.mixer.stopAllAction();
    }
    const modelo = SkeletonUtils.clone(gltf.scene);
    (opciones.ocultar || []).forEach(nombre => {
      const n = modelo.getObjectByName(nombre);
      if (n) n.visible = false;
    });
    this.pivote.add(modelo);
    this.modelo = modelo;

    this.mixer = new THREE.AnimationMixer(modelo);
    this.accion = null;
    if (gltf.animations[0]) {
      this.accion = this.mixer.clipAction(gltf.animations[0]);
      this.accion.play();
      this.mixer.update(0);
    }

    // Caja precisa con la pose real del esqueleto (rig de Mixamo con escalas internas)
    modelo.position.set(0, 0, 0);
    this.pivote.updateMatrixWorld(true);
    const caja = new THREE.Box3();
    const tmp = new THREE.Box3();
    if (opciones.caja) {
      caja.min.fromArray(opciones.caja.min);
      caja.max.fromArray(opciones.caja.max);
    } else modelo.traverse(o => {
      if (!o.visible) return;
      if (o.isSkinnedMesh) {
        o.skeleton.update();
        o.computeBoundingBox();
        tmp.copy(o.boundingBox).applyMatrix4(o.matrixWorld);
        caja.union(tmp);
      } else if (o.isMesh) {
        tmp.setFromObject(o, true);
        caja.union(tmp);
      }
    });
    if (!opciones.caja) {
      const pivInv = new THREE.Matrix4().copy(this.pivote.matrixWorld).invert();
      caja.applyMatrix4(pivInv);
    }
    const tam = caja.getSize(new THREE.Vector3());
    const centro = caja.getCenter(new THREE.Vector3());
    // Normaliza: pies en y=0 y centrado en X/Z
    modelo.position.set(-centro.x, -caja.min.y, -centro.z);
    this.altura = tam.y || 1;
    this.radio = Math.max(tam.x, tam.z, tam.y) / 2;
    this.tam = tam;
    // Ajusta la caja de sombras al tamaño del modelo (personaje o escenario)
    const escala = Math.max(this.altura, tam.x * 0.5, tam.z * 0.5, 1);
    const r = Math.max(this.altura * 1.2, Math.max(tam.x, tam.z) * 0.65, 1.2);
    const sc = this.key.shadow.camera;
    sc.left = sc.bottom = -r; sc.right = sc.top = r; sc.far = r * 8;
    sc.updateProjectionMatrix();
    this.key.position.set(1.6, 3.2, 2.4).multiplyScalar(escala);
    this.suelo.scale.setScalar(escala);
    return modelo;
  }

  encuadreFrontal() {
    const h = this.altura;
    const fov = THREE.MathUtils.degToRad(this.camera.fov);
    let dist = (h * 0.56) / Math.tan(fov / 2);
    if (this.camera.aspect < 1) dist /= Math.max(this.camera.aspect, 0.55);
    return {
      pos: new THREE.Vector3(0, h * 0.55, dist),
      target: new THREE.Vector3(0, h * 0.5, 0)
    };
  }

  render(dt) {
    if (this.mixer) this.mixer.update(dt);
    this.renderer.render(this.scene, this.camera);
  }
}
