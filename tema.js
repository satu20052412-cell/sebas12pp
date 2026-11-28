/* =========================================================
   tema.js — Alternador global Modo Claro / Modo Oscuro
   Se carga en <head> (sin defer) para aplicar el tema antes
   del primer pintado y evitar parpadeos.
   Clave localStorage: "tema-portafolio" ("light" | "dark")
========================================================= */
(function () {
  'use strict';

  var CLAVE = 'tema-portafolio';
  var raiz = document.documentElement;

  function leer() {
    try { return localStorage.getItem(CLAVE); } catch (e) { return null; }
  }
  function guardar(valor) {
    try { localStorage.setItem(CLAVE, valor); } catch (e) { /* modo privado */ }
  }

  // 1. Aplicar inmediatamente: preferencia guardada > atributo de la página > sistema
  var guardado = leer();
  var inicial = guardado ||
    raiz.getAttribute('data-theme') ||
    (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  raiz.setAttribute('data-theme', inicial);

  function actual() { return raiz.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'; }

  function pintarBotones() {
    var oscuro = actual() === 'dark';
    document.querySelectorAll('[data-tema-toggle]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', String(oscuro));
      var txt = btn.querySelector('.tema-texto') || btn;
      txt.textContent = oscuro ? 'Modo claro' : 'Modo oscuro';
      btn.setAttribute('title', oscuro ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro');
    });
  }

  function cambiar() {
    var nuevo = actual() === 'dark' ? 'light' : 'dark';
    raiz.setAttribute('data-theme', nuevo);
    guardar(nuevo);
    pintarBotones();
    // Aviso para módulos 3D (ajuste de iluminación / fondo)
    document.dispatchEvent(new CustomEvent('tema:cambio', { detail: { tema: nuevo } }));
  }

  // API pública mínima
  window.TemaPortafolio = { actual: actual, cambiar: cambiar };

  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('[data-tema-toggle]').forEach(function (btn) {
      btn.addEventListener('click', cambiar);
    });
    pintarBotones();
  });

  // Sincroniza pestañas abiertas del mismo portafolio
  window.addEventListener('storage', function (e) {
    if (e.key === CLAVE && (e.newValue === 'dark' || e.newValue === 'light')) {
      raiz.setAttribute('data-theme', e.newValue);
      pintarBotones();
      document.dispatchEvent(new CustomEvent('tema:cambio', { detail: { tema: e.newValue } }));
    }
  });
})();
