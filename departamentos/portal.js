// Validación por área: solo la lista de titulación del período en revisión.
import {acceso} from '../core/cuentas.js';
import {requisitos,estados,estadoDe,areas,textoSecretaria,faltantesParaCarpeta,situacion,situaciones} from '../core/catalogo.js';
import {expedientes,cambiarEstado,cambiarVarios,nota,proceso} from '../core/datos.js';
import {copia} from '../core/copia.js';
import {norm,cedulaValida,leerCedulas} from '../core/texto.js';
import {leerArchivo} from '../core/excel.js';
import {h,boton,campo,selector,etiqueta,decir,mensaje} from '../core/ui.js';
const area=document.body.dataset.area,rol=area==='secretaria'?'secretaria':'area';
const catalogo=requisitos.filter(c=>rol==='secretaria'||c.area===area&&c.doble);
const vista=document.getElementById('vista');
const VISTAS={validar:'Por validar',espera:'Falta el área',aprobado:'Aprobados',rechazado:'Rechazados',todos:'Todos'};
function grupo(r,c){
  const s=estadoDe(r,c.codigo,rol);if(s==='Aprobado')return 'aprobado';if(s==='Rechazado')return 'rechazado';
  return rol==='secretaria'&&(c.doble?estadoDe(r,c.codigo,'area')!=='Aprobado':faltantesParaCarpeta(r).length)?'espera':'validar';
}
function pedirMotivo(n){return new Promise(ok=>{
  const t=h('textarea',{rows:3,maxLength:500}),fin=v=>{d.close();d.remove();ok(v)};
  const d=h('dialog',{},h('h3',{},'Rechazar '+(n===1?'a 1 estudiante':'a '+n+' estudiantes')),campo('Motivo',t),boton('Rechazar',()=>{const v=t.value.trim();if(!v){t.focus();throw Error('Escribe el motivo del rechazo.')}fin(v)},'principal'),boton('Cancelar',()=>fin(null)));
  d.oncancel=e=>{e.preventDefault();fin(null)};document.body.append(d);d.showModal();
})}
acceso({nodo:document.getElementById('login'),titulo:'Acceso de '+areas[area],aceptar:c=>c.rol==='admin'||c.rol==='area'&&c.area===area,async alEntrar(cuenta,salir){
  vista.hidden=false;vista.replaceChildren(h('p',{className:'tenue'},'Abriendo la lista…'));
  const cabeza=(...x)=>h('div',{className:'cabeza'},h('div',{},...x),h('span',{className:'tenue'},cuenta.nombre),boton('Salir',salir));
  const p=await proceso();
  if(!p.activo){vista.replaceChildren(cabeza(h('h2',{},'Validación de requisitos')),h('p',{},'Titulación todavía no ha cargado la lista de estudiantes que van a titularse.'));return}
  await copia.abrir(cuenta.id,p.activo);
  let req=catalogo[0],ver='validar',abierto=null,extra=null;const sel=new Set();
  const t=h('input',{type:'search',placeholder:'Cédula, nombre o apellido'}),ca=h('select'),piezas=h('div',{className:'resumen'}),filtros=h('div',{className:'pestanas'}),lista=h('div'),barra=h('div',{className:'barra',hidden:true}),titulo=h('p',{className:'tenue'});
  const cargarCarreras=()=>{const v=ca.value;ca.replaceChildren(...selector([...new Set(copia.lista.map(r=>r.carrera))].sort(),'','Todas').children);ca.value=v};
  const base=()=>{if(extra)return extra;const q=norm(t.value).split(' ').filter(Boolean);return copia.lista.filter(r=>(!ca.value||r.carrera===ca.value)&&q.every(x=>r.busca.includes(x)||r.cedula.startsWith(x)))};
  const visibles=()=>base().filter(r=>ver==='todos'||grupo(r,req)===ver);
  const elegible=r=>grupo(r,req)!=='espera';
  function guardado(r){if(extra)extra=extra.map(x=>x.id===r.id?r:x);if(r.proceso===p.activo)copia.poner(r)}
  async function aplicar(ids,nuevo){
    let texto='';if(nuevo==='Rechazado'){texto=await pedirMotivo(ids.length);if(texto===null)return}
    else if(ids.length>1&&!confirm('¿Marcar como '+nuevo+' «'+req.nombre+'» a '+ids.length+' estudiantes?'))return;
    let n=0;const errores=await cambiarVarios(cuenta,ids,req.codigo,rol,nuevo,texto,r=>{n++;guardado(r);sel.delete(r.id);if(ids.length>1)decir('Guardando '+n+' de '+ids.length+'…')});
    abierto=null;dibujar();
    if(errores.length)decir(n+' guardados. No se pudo con '+(ids.length-n)+': '+mensaje(errores[0].e),'error');else decir(n===1?'Guardado: '+nuevo+'.':n+' estudiantes: '+nuevo+'.','ok');
  }
  function detalle(r){
    const s=selector(estados,estadoDe(r,req.codigo,rol)),n=h('input',{maxLength:500,placeholder:'Obligatoria si rechazas'});nota(r.id,req.codigo,rol).then(x=>{if(!n.value)n.value=x}).catch(()=>{});
    return h('div',{className:'detalle'},h('div',{className:'inds'},requisitos.map(c=>{const k=situacion(r,c);return h('span',{className:'ind '+k,title:c.nombre+': '+situaciones[k][1],role:'img',ariaLabel:c.nombre+': '+situaciones[k][1]},h('b',{},c.codigo),h('i',{},situaciones[k][0]))})),
      h('div',{className:'linea'},campo('Estado',s),campo('Observación',n),boton('Guardar',async()=>{const x=await cambiarEstado(cuenta,r.id,req.codigo,rol,s.value,n.value);guardado(x);abierto=null;dibujar();decir('Guardado.'+(x.revalidar?' Secretaría deberá validarlo de nuevo.':''),'ok')},'principal')));
  }
  function fila(r){
    const g=grupo(r,req),m=h('input',{type:'checkbox',checked:sel.has(r.id),disabled:!elegible(r),ariaLabel:'Seleccionar a '+r.nombre,onchange:()=>{m.checked?sel.add(r.id):sel.delete(r.id);pintarBarra()}});
    const act=rol==='secretaria'?textoSecretaria(r,req):estadoDe(r,req.codigo,'area');
    return h('div',{className:'valida'},m,h('div',{className:'quien'},h('strong',{},r.nombre),h('small',{},[r.cedula,r.carrera,r.sede].join(' · '))),
      h('div',{className:'como'},etiqueta(act),rol==='area'?(g==='aprobado'?h('small',{},'Secretaría: '+textoSecretaria(r,req)):''):req.doble?h('small',{},areas[req.area]+': '+estadoDe(r,req.codigo,'area')):h('small',{},faltantesParaCarpeta(r).length?'Faltan '+faltantesParaCarpeta(r).length+' requisitos':'Todo completo')),
      h('div',{className:'hacer'},g==='validar'||g==='rechazado'?boton('Aprobar',()=>aplicar([r.id],'Aprobado'),'principal'):'',boton(abierto===r.id?'Cerrar':'Detalle',()=>{abierto=abierto===r.id?null:r.id;dibujar()})),abierto===r.id?detalle(r):'');
  }
  function pintarBarra(){
    barra.hidden=!sel.size;barra.replaceChildren(h('strong',{},sel.size+(sel.size===1?' seleccionado':' seleccionados')),boton('Aprobar',()=>aplicar([...sel],'Aprobado'),'principal'),boton('Pendiente',()=>aplicar([...sel],'Pendiente')),boton('Rechazar',()=>aplicar([...sel],'Rechazado'),'peligro'),boton('Quitar selección',()=>{sel.clear();dibujar()},'enlace'));
  }
  let limite=50;
  function dibujar(){
    piezas.hidden=catalogo.length<2;piezas.replaceChildren(...catalogo.map(c=>{const n=copia.lista.filter(r=>grupo(r,c)==='validar').length,b=boton('',()=>{req=c;sel.clear();abierto=null;limite=50;dibujar()});b.title=c.nombre;b.setAttribute('aria-pressed',c===req);b.append(h('b',{},c.codigo),h('span',{},n?n+' por validar':'Al día'));if(n)b.classList.add('hay');return b}));
    const todos=base(),v=visibles();
    filtros.replaceChildren(...Object.entries(VISTAS).filter(([k])=>k!=='espera'||rol==='secretaria').map(([k,x])=>{const b=boton(x+' '+(k==='todos'?todos.length:todos.filter(r=>grupo(r,req)===k).length),()=>{ver=k;sel.clear();abierto=null;limite=50;dibujar()});b.setAttribute('aria-pressed',k===ver);return b}));
    titulo.textContent=req.nombre+(extra?' · resultado fuera de la lista':'');
    const eleg=v.filter(elegible),todo=h('input',{type:'checkbox',checked:!!eleg.length&&eleg.every(r=>sel.has(r.id)),disabled:!eleg.length,onchange:()=>{eleg.forEach(r=>todo.checked?sel.add(r.id):sel.delete(r.id));dibujar()}});
    lista.replaceChildren(eleg.length?h('label',{className:'marca todos'},todo,'Seleccionar los '+eleg.length+' de esta vista'):'',...v.slice(0,limite).map(fila),v.length?'':h('p',{className:'tenue'},ver==='validar'&&!t.value?'No hay nadie por validar. Estás al día.':'Ningún estudiante en esta vista.'),v.length>limite?boton('Ver más',()=>{limite+=50;dibujar()}):'',!v.length&&!extra&&cedulaValida(t.value.trim())&&!base().length?boton('Buscar esta cédula fuera de la lista',async()=>{const x=await expedientes({texto:t.value});if(!x.filas.length)throw Error('Esa cédula no está en la base. Avisa a Titulación.');extra=x.filas;ver='todos';dibujar()}):'');
    pintarBarra();
  }
  let k;t.oninput=()=>{clearTimeout(k);k=setTimeout(()=>{extra=null;limite=50;dibujar()},150)};ca.onchange=()=>{extra=null;limite=50;sel.clear();dibujar()};
  const archivo=h('input',{type:'file',accept:'.xlsx,.xls,.csv',hidden:true});
  archivo.onchange=async()=>{try{
    const ceds=leerCedulas(await leerArchivo(archivo.files[0])),m=new Map(copia.lista.map(r=>[r.cedula,r])),fuera=[];let listos=0,espera=0;t.value='';ca.value='';extra=null;sel.clear();ver='todos';
    for(const c of ceds){const r=m.get(c);if(!r)fuera.push(c);else if(estadoDe(r,req.codigo,rol)==='Aprobado')listos++;else if(!elegible(r))espera++;else sel.add(r.id)}
    dibujar();decir(sel.size+' seleccionados del archivo. Revisa y pulsa Aprobar.'+(listos?' '+listos+' ya estaban aprobados.':'')+(espera?' '+espera+' esperan al área.':'')+(fuera.length?' '+fuera.length+' no están en la lista: '+fuera.slice(0,8).join(', ')+(fuera.length>8?'…':''):''),fuera.length||espera?'info':'ok');
  }catch(e){decir(mensaje(e),'error')}finally{archivo.value=''}};
  vista.replaceChildren(cabeza(h('h2',{},'Lista de titulación '+p.activo),h('small',{},copia.lista.length+' estudiantes en la lista')),piezas,h('div',{className:'linea'},campo('Buscar',t),campo('Carrera',ca),boton('Seleccionar desde Excel',()=>archivo.click()),boton('Actualizar',async()=>{await copia.actualizar();cargarCarreras();dibujar();decir('Lista actualizada.','ok')})),archivo,titulo,filtros,lista,barra);
  cargarCarreras();if(rol==='secretaria')req=catalogo.find(c=>copia.lista.some(r=>grupo(r,c)==='validar'))||req;dibujar();
}});
