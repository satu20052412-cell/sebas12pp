/* =========================================================
   escena3d.js — Sección "Escenario modelado 3D" (parcial 3.er corte)
   Usa el motor compartido visor3d.js (mismo Three.js que los personajes).
   - Carga diferida: el .glb solo se descarga cuando la sección
     se acerca a la pantalla (ahorra datos en la carga inicial).
   - Visor 360°: TrackballControls (rotación libre sin límite polar),
     zoom, pan, pausar/reanudar giro, reiniciar cámara, pantalla completa.
========================================================= */
import { THREE, Visor, reduceMotion } from './visor3d.js';
import { TrackballControls } from 'three/addons/controls/TrackballControls.js';

const ESCENARIO = {
  url: 'assets/models/escenario-parcial3.glb',
  // "Plano" es una ayuda de Blender que tapa media escena: se oculta.
  ocultar: ['Plano'],
  // Encuadre manual: ignora vértices sueltos muy lejanos del objeto "Cube.007"
  caja: { min: [-1.75, 0, -4.35], max: [1.65, 2.1, 0.35] },
  // Dirección de la vista inicial (diagonal frontal izquierda, ligeramente elevada)
  vista: [-0.62, 0.36, 0.7]
};

const cont = document.getElementById('escena-visor');
const marco = document.getElementById('escena-360');

if (cont && marco) {
  const estado = document.getElementById('escena-estado');
  const aviso = cont.querySelector('.inspector-estado-overlay');
  const btnGiro = document.getElementById('esc-btn-autogiro');
  const btnReset = document.getElementById('esc-btn-reset');
  const btnFull = document.getElementById('esc-btn-pantalla');

  let visor = null;
  let controles = null;
  let autoGiro = !reduceMotion;
  let visible = false;
  let iniciado = false;

  const pintar = () => {
    btnGiro.setAttribute('aria-pressed', String(autoGiro));
    btnGiro.textContent = autoGiro ? 'Pausar giro' : 'Reanudar giro';
  };

  function encuadre() {
    const t = visor.tam;
    const objetivo = new THREE.Vector3(0, t.y * 0.32, 0);
    const radio = 0.5 * Math.sqrt(t.x * t.x + t.y * t.y + t.z * t.z);
    const fov = THREE.MathUtils.degToRad(visor.camera.fov);
    let dist = (radio / Math.sin(fov / 2)) * 0.78;
    if (visor.camera.aspect < 1) dist /= Math.max(visor.camera.aspect, 0.6);
    const dir = new THREE.Vector3().fromArray(ESCENARIO.vista).normalize();
    return { pos: objetivo.clone().addScaledVector(dir, dist), objetivo };
  }

  function reiniciar() {
    if (!controles) return;
    const f = encuadre();
    visor.pivote.rotation.set(0, 0, 0);
    controles.target0.copy(f.objetivo);
    controles.position0.copy(f.pos);
    controles.up0.set(0, 1, 0);
    controles.reset();
  }

  async function iniciar() {
    iniciado = true;
    visor = new Visor(cont, { pixelRatioMax: 1.75, sombras: true, sueloSombra: false });
    visor.camera.near = 0.05;
    visor.camera.far = 200;
    visor.key.shadow.mapSize.set(2048, 2048);
    visor.visible = visible;

    controles = new TrackballControls(visor.camera, visor.renderer.domElement);
    controles.rotateSpeed = 3;
    controles.zoomSpeed = 1.1;
    controles.panSpeed = 0.6;
    controles.staticMoving = false;
    controles.dynamicDampingFactor = 0.12;
    controles.minDistance = 0.6;
    controles.maxDistance = 40;
    visor.onResize = () => controles.handleResize();
    controles.handleResize();

    try {
      await visor.ponerModelo(ESCENARIO.url, { ocultar: ESCENARIO.ocultar, caja: ESCENARIO.caja });
      visor.camera.updateProjectionMatrix();
      reiniciar();
      cont.classList.add('is-listo');
      estado.textContent = 'Escenario cargado. Arrastra para rotarlo en 360°.';
    } catch (err) {
      console.error('[Escenario 3D] Error al cargar', ESCENARIO.url, err);
      cont.classList.add('is-error');
      if (aviso) aviso.textContent = 'No se pudo cargar el escenario';
      estado.textContent = 'No se pudo cargar el escenario.';
    }
    bucle();
  }

  // Teclado (accesibilidad)
  cont.addEventListener('keydown', e => {
    if (!visor) return;
    const p = visor.pivote;
    switch (e.key) {
      case 'ArrowLeft': p.rotation.y -= 0.12; break;
      case 'ArrowRight': p.rotation.y += 0.12; break;
      case 'ArrowUp': p.rotation.x -= 0.08; break;
      case 'ArrowDown': p.rotation.x += 0.08; break;
      case '0': reiniciar(); break;
      default: return;
    }
    e.preventDefault();
  });

  btnGiro.addEventListener('click', () => { autoGiro = !autoGiro; pintar(); });
  btnReset.addEventListener('click', reiniciar);
  btnFull.addEventListener('click', () => {
    if (!document.fullscreenElement) marco.requestFullscreen?.();
    else document.exitFullscreen?.();
  });
  document.addEventListener('tema:cambio', () => visor && visor.aplicarTema());
  pintar();

  // Carga diferida + render solo cuando se ve
  new IntersectionObserver(entradas => {
    entradas.forEach(en => {
      visible = en.isIntersecting;
      if (visor) visor.visible = visible;
      if (visible && !iniciado) iniciar();
    });
  }, { rootMargin: '400px' }).observe(cont);

  const reloj = new THREE.Clock();
  function bucle() {
    requestAnimationFrame(bucle);
    const dt = Math.min(reloj.getDelta(), 0.05);
    if (document.hidden || !visor || !visible) return;
    if (autoGiro && visor.modelo) visor.pivote.rotation.y += 0.18 * dt;
    controles.update();
    visor.render(dt);
  }
}
