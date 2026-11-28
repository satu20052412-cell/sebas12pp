/* =========================================================
   personajes3d.js — Sección "Personajes modelado 3D"
   Módulo ES (Three.js por importmap). Motor compartido en visor3d.js.
   - Carga cada .glb UNA sola vez y lo clona (SkeletonUtils)
     para tarjetas e inspector.
   - Tarjetas: giro automático en bucle + animación propia.
     Solo se renderizan cuando son visibles (IntersectionObserver).
   - Inspector 360°: TrackballControls (rotación libre en todos
     los ejes, sin límite polar), zoom, pan, pausa/reanudar giro,
     reinicio de cámara y pestañas Akane / Saori / Kaito.
   No comparte nada con A-Frame (ar-experience.html es otra página).
========================================================= */
import { THREE, Visor, reduceMotion } from './visor3d.js';
import { TrackballControls } from 'three/addons/controls/TrackballControls.js';

const PERSONAJES = {
  akane: { nombre: 'Akane', url: 'assets/models/akane.glb' },
  saori: { nombre: 'Saori', url: 'assets/models/saori.glb' },
  kaito: { nombre: 'Kaito', url: 'assets/models/kaito.glb' }
};


/* ---------------- Tarjetas con giro automático ---------------- */
const tarjetas = [];
document.querySelectorAll('[data-visor-tarjeta]').forEach(el => {
  const id = el.getAttribute('data-visor-tarjeta');
  if (!PERSONAJES[id]) return;
  const v = new Visor(el, { pixelRatioMax: 1.5, sombras: true });
  v.id = id;
  v.visible = false;
  v.onResize = () => {
    const f = v.encuadreFrontal();
    v.camera.position.copy(f.pos);
    v.camera.lookAt(f.target);
  };
  v.ponerModelo(PERSONAJES[id].url).then(() => {
    v.onResize();
    el.classList.add('is-listo');
  }).catch(err => {
    console.error('[Personajes 3D] Error al cargar', PERSONAJES[id].url, err);
    el.classList.add('is-error');
    const aviso = el.querySelector('.personaje-cargando');
    if (aviso) aviso.textContent = 'No se pudo cargar el modelo';
  });
  tarjetas.push(v);
});

/* ---------------- Inspector 360° ---------------- */
const contInspector = document.getElementById('inspector-visor');
let inspector = null;
let controles = null;
let autoGiro = !reduceMotion;
let animando = true;
let personajeActivo = 'akane';

const btnGiro = document.getElementById('btn-autogiro');
const btnReset = document.getElementById('btn-reset-camara');
const btnAnim = document.getElementById('btn-animacion');
const btnFull = document.getElementById('btn-pantalla');
const nombreActivo = document.getElementById('inspector-nombre');
const estadoInspector = document.getElementById('inspector-estado');
const pestanas = Array.from(document.querySelectorAll('[data-tab-personaje]'));

function pintarBotones() {
  if (btnGiro) {
    btnGiro.setAttribute('aria-pressed', String(autoGiro));
    btnGiro.textContent = autoGiro ? 'Pausar giro' : 'Reanudar giro';
  }
  if (btnAnim) {
    btnAnim.setAttribute('aria-pressed', String(animando));
    btnAnim.textContent = animando ? 'Pausar animación' : 'Reanudar animación';
  }
}

function reiniciarCamara() {
  if (!inspector || !controles) return;
  const f = inspector.encuadreFrontal();
  inspector.camera.position.copy(f.pos);
  inspector.camera.up.set(0, 1, 0);
  controles.target.copy(f.target);
  inspector.camera.lookAt(f.target);
  inspector.pivote.rotation.set(0, 0, 0);
  // Nuevo estado "inicial" para controls.reset()
  controles.target0.copy(controles.target);
  controles.position0.copy(inspector.camera.position);
  controles.up0.copy(inspector.camera.up);
  controles.reset();
}

async function seleccionar(id, { enfocar = false } = {}) {
  if (!PERSONAJES[id]) return;
  personajeActivo = id;
  pestanas.forEach(t => {
    const activo = t.getAttribute('data-tab-personaje') === id;
    t.setAttribute('aria-selected', String(activo));
    t.tabIndex = activo ? 0 : -1;
  });
  document.querySelectorAll('.personaje-card').forEach(c =>
    c.classList.toggle('is-activa', c.getAttribute('data-personaje') === id));
  if (nombreActivo) nombreActivo.textContent = PERSONAJES[id].nombre;
  if (contInspector) {
    contInspector.setAttribute('aria-label', `Visor 360° del personaje ${PERSONAJES[id].nombre}`);
    contInspector.classList.remove('is-listo', 'is-error');
  }
  if (estadoInspector) estadoInspector.textContent = `Cargando ${PERSONAJES[id].nombre}…`;

  if (enfocar) {
    document.getElementById('inspector-360')
      ?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  }

  if (!inspector) return;
  try {
    await inspector.ponerModelo(PERSONAJES[id].url);
    if (personajeActivo !== id) return; // el usuario cambió de pestaña mientras cargaba
    if (inspector.accion) inspector.accion.paused = !animando;
    reiniciarCamara();
    contInspector.classList.add('is-listo');
    if (estadoInspector) estadoInspector.textContent = `${PERSONAJES[id].nombre} listo para inspección 360°`;
  } catch (err) {
    console.error('[Personajes 3D] Error en el inspector', err);
    contInspector.classList.add('is-error');
    if (estadoInspector) estadoInspector.textContent = `No se pudo cargar ${PERSONAJES[id].nombre}`;
  }
}

if (contInspector) {
  inspector = new Visor(contInspector, { pixelRatioMax: 2, sombras: true });
  inspector.visible = false;
  controles = new TrackballControls(inspector.camera, inspector.renderer.domElement);
  controles.rotateSpeed = 3.2;
  controles.zoomSpeed = 1.1;
  controles.panSpeed = 0.6;
  controles.staticMoving = false;          // inercia suave
  controles.dynamicDampingFactor = 0.12;
  controles.minDistance = 0.4;
  controles.maxDistance = 12;
  inspector.onResize = () => controles && controles.handleResize();
  controles.handleResize();

  // Teclado: flechas rotan, +/- zoom, 0 reinicia (accesibilidad)
  contInspector.addEventListener('keydown', e => {
    const p = inspector.pivote;
    const paso = 0.12;
    switch (e.key) {
      case 'ArrowLeft': p.rotation.y -= paso; break;
      case 'ArrowRight': p.rotation.y += paso; break;
      case 'ArrowUp': p.rotation.x -= paso; break;
      case 'ArrowDown': p.rotation.x += paso; break;
      case '+': case '=': inspector.camera.position.lerp(controles.target, 0.12); break;
      case '-': case '_': inspector.camera.position.sub(controles.target).multiplyScalar(1.12).add(controles.target); break;
      case '0': reiniciarCamara(); break;
      default: return;
    }
    e.preventDefault();
  });

  btnGiro?.addEventListener('click', () => { autoGiro = !autoGiro; pintarBotones(); });
  btnAnim?.addEventListener('click', () => {
    animando = !animando;
    if (inspector.accion) inspector.accion.paused = !animando;
    pintarBotones();
  });
  btnReset?.addEventListener('click', reiniciarCamara);
  btnFull?.addEventListener('click', () => {
    const marco = document.getElementById('inspector-360');
    if (!document.fullscreenElement) marco?.requestFullscreen?.();
    else document.exitFullscreen?.();
  });

  // Pestañas (con navegación por flechas según WAI-ARIA)
  pestanas.forEach((t, i) => {
    t.addEventListener('click', () => seleccionar(t.getAttribute('data-tab-personaje')));
    t.addEventListener('keydown', e => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      const n = (i + (e.key === 'ArrowRight' ? 1 : -1) + pestanas.length) % pestanas.length;
      pestanas[n].focus();
      pestanas[n].click();
    });
  });

  // Tarjetas → abren el inspector con ese personaje
  document.querySelectorAll('.personaje-card').forEach(card => {
    const id = card.getAttribute('data-personaje');
    card.addEventListener('click', () => seleccionar(id, { enfocar: true }));
  });

  pintarBotones();
  seleccionar(personajeActivo);
}

/* ---------------- Visibilidad: solo se dibuja lo que se ve ---------------- */
const todos = inspector ? [...tarjetas, inspector] : tarjetas;
const io = new IntersectionObserver(entradas => {
  entradas.forEach(en => {
    const v = todos.find(x => x.contenedor === en.target);
    if (v) v.visible = en.isIntersecting;
  });
}, { rootMargin: '120px' });
todos.forEach(v => io.observe(v.contenedor));

document.addEventListener('tema:cambio', () => todos.forEach(v => v.aplicarTema()));

/* ---------------- Bucle único de animación ---------------- */
const reloj = new THREE.Clock();
const VEL_TARJETA = 0.45;   // rad/s
const VEL_INSPECTOR = 0.35; // rad/s

function bucle() {
  requestAnimationFrame(bucle);
  if (document.hidden) { reloj.getDelta(); return; }
  const dt = Math.min(reloj.getDelta(), 0.05);

  for (const v of tarjetas) {
    if (!v.visible || !v.modelo) continue;
    if (!reduceMotion) v.pivote.rotation.y += VEL_TARJETA * dt;
    v.render(dt);
  }

  if (inspector && inspector.visible) {
    if (autoGiro && inspector.modelo) inspector.pivote.rotation.y += VEL_INSPECTOR * dt;
    controles.update();
    inspector.render(animando ? dt : 0);
  }
}
bucle();
