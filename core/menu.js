// Panel lateral: fijo en computadora, desplegable en celular.
import {h,boton} from './ui.js';
const TRAZOS={
  ficha:'M4 4h16v16H4zM9 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4M6 16v-1a3 3 0 0 1 6 0v1M14 9h4M14 13h4M14 17h4',
  estudiantes:'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M2 21v-1a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v1M16 3.5a4 4 0 0 1 0 7M19 14.5a6 6 0 0 1 3 5.5v1',
  excel:'M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M12 18v-6M9 14.5l3-3 3 3',
  qr:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2M14 18v2M18 18h2v2h-2z',
  inscripciones:'M9 4H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2M9 3h6v4H9zM9 14l2 2 4-4',
  control:'M4 6l1.5 1.5L8 5M4 13l1.5 1.5L8 12M4 20l1.5 1.5L8 19M12 6h8M12 13h8M12 20h8',
  estadisticas:'M4 20h16M7 20v-7M12 20V5M17 20v-10',
  modalidad:'M4 19V6a2 2 0 0 1 2-2h12v16H6a2 2 0 0 1-2-2 2 2 0 0 1 2-2h12M9 8h5',
  historial:'M4 5v5h5M4.5 10a8 8 0 1 1-.5 4M12 8v5l3 2',
  usuarios:'M15 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21v-1a6 6 0 0 1 6-6h1M18 14v6M15 17h6',
  portales:'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1',
  configuracion:'M4 7h9M17 7h3M4 17h3M11 17h9M15 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4M9 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4',
  salir:'M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M15 8l4 4-4 4M19 12H9',
  menu:'M4 7h16M4 12h16M4 17h16'
};
function icono(n){const N='http://www.w3.org/2000/svg',s=document.createElementNS(N,'svg'),p=document.createElementNS(N,'path');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('aria-hidden','true');s.setAttribute('class','icono');p.setAttribute('d',TRAZOS[n]);s.append(p);return s}
// grupos: [[título, [[texto, icono, abrir], …]], …]. Devuelve ir(texto).
export function menu({nav,grupos,cuenta,salir,cargando}){
  const cabecera=document.querySelector('header'),botones=new Map(),angosta=matchMedia('(max-width:860px)');
  const abrir=v=>{document.body.classList.toggle('menu-abierto',v);alternar.setAttribute('aria-expanded',v);if(v)nav.querySelector('button').focus()};
  const alternar=h('button',{type:'button',className:'alternar','aria-controls':'nav','aria-expanded':'false',ariaLabel:'Menú',onclick:()=>abrir(!document.body.classList.contains('menu-abierto'))},icono('menu'));
  const velo=h('div',{className:'velo',onclick:()=>abrir(false)});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('menu-abierto')){abrir(false);alternar.focus()}});
  const ir=async t=>{const b=botones.get(t);for(const [k,x] of botones)k===t?x.setAttribute('aria-current','page'):x.removeAttribute('aria-current');if(angosta.matches)abrir(false);cargando?.();scrollTo(0,0);await b.abrirVista()};
  const opcion=(t,i,fn)=>{const b=boton('',()=>ir(t));b.append(icono(i),h('span',{},t));b.abrirVista=fn;botones.set(t,b);return b};
  const s=boton('',salir,'salir');s.append(icono('salir'),h('span',{},'Salir'));
  nav.setAttribute('aria-label','Menú principal');
  nav.replaceChildren(...grupos.map(([titulo,ops])=>h('div',{className:'grupo'},h('p',{},titulo),ops.map(o=>opcion(...o)))),h('div',{className:'pie'},h('p',{},cuenta.nombre),s));
  cabecera.prepend(alternar);document.body.append(velo);document.body.classList.add('con-menu');nav.hidden=false;
  return ir;
}
