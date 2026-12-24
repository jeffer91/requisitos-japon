import {acceso} from '../core/cuentas.js';
import {areas} from '../core/catalogo.js';
import {planes} from '../core/datos.js';
import {copia} from '../core/copia.js';
import {h,boton} from '../core/ui.js';
import {validar} from './validar.js';
const area=document.body.dataset.area,vista=document.getElementById('vista');
acceso({nodo:document.getElementById('login'),titulo:'Acceso de '+areas[area],aceptar:c=>c.rol==='admin'||c.rol==='area'&&c.area===area,async alEntrar(cuenta,salir){
  vista.hidden=false;vista.replaceChildren(h('p',{className:'tenue'},'Abriendo la lista…'));
  const activos=(await planes()).filter(p=>p.activo).map(p=>p.nombre),cuerpo=h('div');
  if(activos.length)await copia.abrir(cuenta.id,{planes:activos,area});
  vista.replaceChildren(h('div',{className:'cabeza'},h('span',{className:'tenue'},activos.join(' · ')),h('span',{className:'tenue'},cuenta.nombre),boton('Salir',salir)),cuerpo);
  if(!copia.lista.length){cuerpo.replaceChildren(h('h2',{},'Todavía no hay estudiantes'),h('p',{},'Cuando Titulación cargue la lista, aparecerá aquí.'));return}
  const v=validar(cuerpo,{cuenta,area,planes:activos});
  // Se actualiza sola: al volver a la pestaña y cada 10 minutos.
  let ultima=Date.now();const refrescar=async min=>{if(document.hidden||Date.now()-ultima<min)return;ultima=Date.now();try{if(await copia.actualizar())v.dibujar()}catch{}};
  document.addEventListener('visibilitychange',()=>refrescar(60000));setInterval(()=>refrescar(0),600000);
}});
