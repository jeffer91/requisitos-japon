// Pantalla de validación: quién falta y qué decidir. La usan los portales de área y Administración.
import {requisitos,estadoDe,areas,areaLista,faltantesParaCarpeta} from '../core/catalogo.js';
import {cambiarLote,nota} from '../core/datos.js';
import {copia} from '../core/copia.js';
import {norm,leerCedulas} from '../core/texto.js';
import {leerArchivo} from '../core/excel.js';
import {h,boton,campo,etiqueta,decir,mensaje} from '../core/ui.js';
const DICHO={'Aprobado':'aprobado','No aplica':'marcado como «No aplica»','Rechazado':'marcado como «No cumple»','Sin verificar':'por revisar','Pendiente':'por revisar'};
export const letrero=e=>e==='Rechazado'?'No cumple':e;
export const requisitosDe=area=>requisitos.filter(c=>area==='secretaria'||c.area===area&&c.doble);
export function falta(r,c,rol){
  const s=estadoDe(r,c.codigo,'secretaria');
  if(rol==='area')return s==='Rechazado'||!['Aprobado','No aplica','Rechazado'].includes(estadoDe(r,c.codigo,'area'));
  return !['Aprobado','Rechazado'].includes(s)&&(c.doble?areaLista(r,c):!faltantesParaCarpeta(r).length);
}
const revisado=(r,c,rol)=>!falta(r,c,rol)&&(rol==='area'||['Aprobado','Rechazado'].includes(estadoDe(r,c.codigo,'secretaria')));
function pedirMotivo(n){return new Promise(ok=>{
  const t=h('textarea',{rows:3,maxLength:500}),fin=v=>{d.close();d.remove();ok(v)};
  const d=h('dialog',{},h('h3',{},n===1?'¿Qué le falta?':'¿Qué les falta a los '+n+'?'),campo('Motivo',t),boton('Guardar',()=>{const v=t.value.trim();if(!v){t.focus();throw Error('Escribe el motivo.')}fin(v)},'principal'),boton('Cancelar',()=>fin(null)));
  d.oncancel=e=>{e.preventDefault();fin(null)};document.body.append(d);d.showModal();t.focus();
})}
// planes: nombres en revisión. excel: permite marcar desde un archivo (solo Administración).
export function validar(nodo,{cuenta,area,planes,excel=false}){
  const rol=area==='secretaria'?'secretaria':'area',catalogo=requisitosDe(area),mios=()=>copia.lista.filter(r=>planes.includes(r.proceso));
  let req=catalogo.find(c=>mios().some(r=>falta(r,c,rol)))||catalogo[0],hechos=false,corrige=null,limite=50;const sel=new Set();
  const t=h('input',{type:'search',placeholder:'Buscar por nombre o cédula',ariaLabel:'Buscar'}),piezas=h('div',{className:'resumen'}),cuentaF=h('div',{className:'faltan'}),lista=h('div'),barra=h('div',{className:'barra',hidden:true});
  async function aplicar(rs,nuevo,texto){
    if(nuevo==='Rechazado'&&texto===undefined){texto=await pedirMotivo(rs.length);if(texto===null)return}
    if(rs.length>20&&!confirm('¿Guardar «'+letrero(nuevo)+'» para '+rs.length+' estudiantes?'))return;
    let ok=[],error;try{ok=await cambiarLote(cuenta,rs,req.codigo,rol,nuevo,texto,n=>{if(rs.length>400)decir('Guardando '+n+' de '+rs.length+'…')})}catch(e){ok=e.hechos||[];error=e}
    ok.forEach(r=>{copia.poner(r);sel.delete(r.id)});corrige=null;dibujar();
    if(error)return decir((ok.length?ok.length+' guardados. ':'')+mensaje(error),'error');
    const c=req;decir((ok.length===1?ok[0].nombre+': '+DICHO[nuevo]:ok.length+' estudiantes: '+DICHO[nuevo])+'. ','ok',['Deshacer',()=>deshacer(ok,c)]);
  }
  async function deshacer(rs,c){
    try{const g=new Map();rs.forEach(r=>g.set(r.antes,[...(g.get(r.antes)||[]),r]));
      for(const [antes,x] of g)(await cambiarLote(cuenta,x,c.codigo,rol,antes,antes==='Rechazado'?'Se deshizo un cambio':'')).forEach(r=>copia.poner(r));
      dibujar();decir('Deshecho.','ok')}catch(e){dibujar();decir(mensaje(e),'error')}
  }
  const botones=(rs,corto)=>[boton(corto?'Aprobar':'Aprobar seleccionados',()=>aplicar(rs(),'Aprobado'),'principal'),rol==='area'?boton('No aplica',()=>aplicar(rs(),'No aplica')):null,boton('No cumple',()=>aplicar(rs(),'Rechazado'),'peligro')];
  function fila(r){
    const pend=falta(r,req,rol),act=estadoDe(r,req.codigo,rol),m=pend?h('input',{type:'checkbox',checked:sel.has(r.id),ariaLabel:'Seleccionar a '+r.nombre,onchange:()=>{m.checked?sel.add(r.id):sel.delete(r.id);pintarBarra()}}):h('span');
    const aviso=h('small',{className:'devuelto'});
    if(rol==='area'&&estadoDe(r,req.codigo,'secretaria')==='Rechazado'){aviso.textContent='Secretaría lo devolvió';nota(r.id,req.codigo,'secretaria').then(x=>{if(x)aviso.textContent='Secretaría lo devolvió: '+x}).catch(()=>{})}
    else if(rol==='secretaria'&&estadoDe(r,req.codigo,'area')==='No aplica'){aviso.textContent=areas[req.area]+' indicó que no aplica';aviso.classList.add('nota')}
    return h('div',{className:'valida'},m,h('div',{},h('strong',{},r.nombre),h('small',{},[r.cedula,r.carrera,planes.length>1&&r.proceso].filter(Boolean).join(' · ')),aviso.textContent?aviso:''),
      h('div',{className:'hacer'},...(pend||corrige===r.id?botones(()=>[r],true):[etiqueta(letrero(act)),boton('Corregir',()=>{corrige=r.id;dibujar()},'enlace')])));
  }
  function pintarBarra(){barra.hidden=!sel.size;const rs=()=>mios().filter(r=>sel.has(r.id));barra.replaceChildren(h('strong',{},sel.size+(sel.size===1?' seleccionado':' seleccionados')),...botones(rs).filter(Boolean),boton('Cancelar',()=>{sel.clear();dibujar()},'enlace'))}
  function dibujar(){
    const base=mios(),faltan=base.filter(r=>falta(r,req,rol)),listos=base.filter(r=>revisado(r,req,rol)),total=faltan.length+listos.length;
    piezas.hidden=catalogo.length<2;piezas.replaceChildren(...catalogo.map(c=>{const n=base.filter(r=>falta(r,c,rol)).length,b=boton('',()=>{req=c;sel.clear();corrige=null;hechos=false;limite=50;dibujar()});b.title=c.nombre;b.setAttribute('aria-pressed',c===req);b.append(h('b',{},c.sigla),h('span',{},n?'Faltan '+n:'Al día'));if(n)b.classList.add('hay');return b}));
    cuentaF.replaceChildren(h('h2',{},req.nombre),h('p',{},faltan.length?h('span',{},'Te faltan ',h('strong',{},faltan.length),' de '+total):total?h('strong',{},rol==='area'?'¡Terminaste! Revisaste a los '+total+'.':'Estás al día.'):rol==='secretaria'?'Aún no llega nada por revisar en este requisito.':'La lista está vacía.'),h('progress',{max:total||1,value:listos.length,ariaLabel:'Avance'}));
    const q=norm(t.value).split(' ').filter(Boolean),donde=q.length?[...faltan,...listos]:hechos?listos:faltan,v=donde.filter(r=>q.every(x=>r.busca.includes(x)||r.cedula.startsWith(x))),eleg=v.filter(r=>falta(r,req,rol));
    const todo=h('input',{type:'checkbox',checked:!!eleg.length&&eleg.every(r=>sel.has(r.id)),onchange:()=>{eleg.forEach(r=>todo.checked?sel.add(r.id):sel.delete(r.id));dibujar()}});
    lista.replaceChildren(eleg.length>1?h('label',{className:'marca todos'},todo,'Seleccionar todos ('+eleg.length+')'):'',...v.slice(0,limite).map(fila),q.length&&!v.length?h('p',{className:'tenue'},'No está en la lista. Avisa a Titulación.'):'',v.length>limite?boton('Ver más',()=>{limite+=50;dibujar()}):'',!q.length&&listos.length?boton(hechos?'← Volver a los que faltan':'Ver los ya revisados ('+listos.length+')',()=>{hechos=!hechos;corrige=null;sel.clear();limite=50;dibujar()},'enlace'):'');
    pintarBarra();
  }
  let k;t.oninput=()=>{clearTimeout(k);k=setTimeout(()=>{limite=50;dibujar()},150)};
  const archivo=h('input',{type:'file',accept:'.xlsx,.xls,.csv',hidden:true});
  archivo.onchange=async()=>{try{
    const m=new Map(mios().map(r=>[r.cedula,r])),fuera=[];let ya=0;t.value='';hechos=false;sel.clear();
    for(const c of leerCedulas(await leerArchivo(archivo.files[0]))){const r=m.get(c);if(!r)fuera.push(c);else if(falta(r,req,rol))sel.add(r.id);else ya++}
    dibujar();decir(sel.size+' marcados desde el archivo. Revisa y pulsa «Aprobar seleccionados».'+(ya?' '+ya+' no estaban por revisar.':'')+(fuera.length?' '+fuera.length+' no están en la lista: '+fuera.slice(0,8).join(', ')+(fuera.length>8?'…':''):''),fuera.length?'info':'ok');
  }catch(e){decir(mensaje(e),'error')}finally{archivo.value=''}};
  nodo.replaceChildren(piezas,cuentaF,h('div',{className:'linea'},h('div',{className:'campo'},t),excel?boton('Marcar desde Excel',()=>archivo.click()):''),archivo,lista,barra);dibujar();
  return {dibujar:()=>{if(!document.querySelector('dialog[open]'))dibujar()}};
}
