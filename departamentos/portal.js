import {acceso} from '../core/cuentas.js';
import {requisitos,estados,estadoDe,areas} from '../core/catalogo.js';
import {expedientes,cambiarEstado,nota,listas} from '../core/datos.js';
import {h,boton,campo,selector,etiqueta,decir} from '../core/ui.js';
const area=document.body.dataset.area,rol=area==='secretaria'?'secretaria':'area';
const catalogo=requisitos.filter(c=>area==='secretaria'||c.area===area&&c.doble);
const vista=document.getElementById('vista');let cuenta;
function bloque(r,c,alGuardar){
  const caja=h('div',{className:'req'}),actual=estadoDe(r,c.codigo,rol);
  const otra=rol==='area'?'Secretaría: ':'Área: ',otro=rol==='area'?'secretaria':'area';
  const s=selector(estados,actual),n=h('input',{placeholder:'Observación (obligatoria si rechazas)',maxLength:500,ariaLabel:'Observación de '+c.nombre});
  if(actual==='Rechazado')nota(r.id,c.codigo,rol).then(t=>{if(!n.value)n.value=t}).catch(()=>{});
  s.ariaLabel='Estado de '+c.nombre;
  caja.append(h('strong',{},c.nombre+' '),etiqueta(actual),c.doble?h('small',{},otra+estadoDe(r,c.codigo,otro)):'',h('div',{className:'linea'},campo('Nuevo estado',s),campo('Observación',n),boton('Guardar',async()=>{
    if(s.value===estadoDe(r,c.codigo,rol)&&!n.value.trim())throw Error('No hay cambios que guardar.');
    const x=await cambiarEstado(cuenta,r.id,c.codigo,rol,s.value,n.value);Object.assign(r,x);alGuardar(c);
    decir('Guardado: '+c.nombre+' — '+s.value+(x.revalidar?'. Secretaría deberá validarlo de nuevo.':''),'ok');
  },'principal')));
  return caja;
}
function ficha(r){
  const a=h('article',{},h('h3',{},r.nombre||r.cedula),h('small',{},[r.cedula,r.carrera,r.periodo,r.sede].join(' · ')));
  // Solo se redibuja el requisito guardado (y la carpeta, que puede volver a Pendiente).
  const nodos={},pintar=c=>{const n=bloque(r,c,g=>{pintar(g);if(g.codigo!=='C'&&nodos.C)pintar(catalogo.find(x=>x.codigo==='C'))});if(nodos[c.codigo])nodos[c.codigo].replaceWith(n);else a.append(n);nodos[c.codigo]=n};
  catalogo.forEach(pintar);return a;
}
acceso({nodo:document.getElementById('login'),titulo:'Acceso de '+areas[area],aceptar:c=>c.rol==='admin'||c.rol==='area'&&c.area===area,async alEntrar(c,salir){
  cuenta=c;const l=await listas(),texto=h('input',{type:'search',placeholder:'Cédula o inicio de «Apellidos Nombres»'}),carrera=selector(l.carreras,'','Todas'),periodo=selector(l.periodos,'','Todos');
  const req=selector(catalogo.map(x=>[x.codigo,x.nombre]),catalogo[0].codigo),est=selector(estados,'','Todos'),lista=h('div'),mas=boton('Ver más',()=>buscar(true));let cursor=null;
  async function buscar(sigue=false){
    const f=texto.value.trim()?{texto:texto.value}:{carrera:carrera.value,periodo:periodo.value,extra:est.value?['requisitos.'+req.value+'.'+rol,est.value]:null};
    const x=await expedientes(f,sigue?cursor:null);cursor=x.cursor;if(!sigue)lista.replaceChildren();lista.append(...x.filas.map(ficha));
    if(!lista.children.length)lista.append(h('p',{className:'tenue'},'No hay expedientes con ese filtro.'));mas.hidden=!cursor;
  }
  mas.hidden=true;texto.onkeydown=e=>{if(e.key==='Enter')b.click()};const b=boton('Buscar',()=>buscar(),'principal');
  vista.hidden=false;vista.replaceChildren(h('div',{className:'linea'},h('h2',{style:'flex:1'},'Gestión de requisitos'),h('span',{className:'tenue'},c.nombre),boton('Salir',salir)),h('div',{className:'linea'},campo('Buscar estudiante',texto),campo('Carrera',carrera),campo('Período',periodo),catalogo.length>1?campo('Requisito',req):null,campo('Estado',est),b),h('small',{},'Si escribes en «Buscar estudiante», los demás filtros no se aplican.'),lista,mas);
}});
