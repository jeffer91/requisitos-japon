// Consulta con la cédula. Solo lectura: aquí no se puede cambiar nada.
import {requisitos,estadoDe,situacion,situaciones,areas} from '../core/catalogo.js';
import {porCedula} from '../core/datos.js';
import {cedula as limpiar,legible} from '../core/texto.js';
import {h,boton,campo,decir,mensaje} from '../core/ui.js';
const login=document.getElementById('login'),vista=document.getElementById('vista');
document.body.classList.add('estudiante');
// Se agrupa por lo que el estudiante necesita hacer, no por el orden interno del trámite.
const GRUPOS=[['rechazado','Necesita tu atención'],['secretaria','En revisión de Secretaría'],['pendiente','En trámite'],['sin','Por cumplir'],['completo','Completos']];
const donde=c=>c.doble?areas[c.area]:'Secretaría';
function detalle(r,c,k){
  if(k==='completo')return 'Aprobado';
  if(k==='secretaria')return estadoDe(r,c.codigo,'area')==='No aplica'?donde(c)+' indicó que no aplica':donde(c)+' ya lo aprobó';
  if(k==='rechazado'){const x=['area','secretaria'].filter(q=>(q==='secretaria'||c.doble)&&estadoDe(r,c.codigo,q)==='Rechazado').map(q=>q==='area'?areas[c.area]:'Secretaría');return 'Acércate a '+x.join(' y a ')+' para conocer el motivo'}
  if(c.codigo==='C')return 'Al final, cuando completes lo demás';
  return (k==='pendiente'?'En trámite en ':'Se valida en ')+donde(c);
}
function mostrar(r){
  const todos=requisitos.map(c=>({c,k:situacion(r,c)})),n=todos.filter(x=>x.k==='completo').length,orden=['completo','secretaria','pendiente','rechazado','sin'];
  return h('div',{className:'resultado'},
    h('section',{className:'perfil'},
      h('div',{className:'datos'},h('h2',{},legible(r.nombre)),h('p',{},[legible(r.carrera),r.periodo,legible(r.sede)].filter(x=>!/^sin /i.test(x)).join(' · '))),
      h('p',{className:'cifra'},h('strong',{},n),' de '+requisitos.length),
      h('div',{className:'tramos',role:'img',ariaLabel:n+' de '+requisitos.length+' requisitos completos'},[...todos].sort((a,b)=>orden.indexOf(a.k)-orden.indexOf(b.k)).map(x=>h('span',{className:x.k}))),
      h('p',{className:'modalidad'},'Modalidad de titulación: ',h('strong',{},r.modalidadTitulacion||'sin registrar, consulta en Titulación'))),
    ...GRUPOS.map(([k,t])=>[t,k,todos.filter(x=>x.k===k)]).filter(g=>g[2].length).map(([t,k,xs])=>h('section',{className:'grupo-req'},h('h3',{},t,h('span',{},xs.length)),
      h('ul',{},xs.map(({c})=>h('li',{className:k},h('span',{className:'marca-req','aria-hidden':'true'},k==='sin'?'':situaciones[k][0]),h('div',{},h('strong',{},c.nombre),h('small',{},detalle(r,c,k)))))))));
}
const c=h('input',{inputMode:'numeric',autocomplete:'off',name:'consulta-cedula',maxLength:13,placeholder:'10 dígitos',required:true}),b=h('button',{type:'submit',className:'principal'},'Consultar');
const f=h('form',{},h('h2',{},'Consulta tus requisitos'),h('p',{className:'tenue'},'Mira qué tienes aprobado y qué te falta para titularte.'),campo('Número de cédula',c),b);
f.onsubmit=async e=>{e.preventDefault();b.disabled=true;decir('Consultando…');try{
  const ced=limpiar(c.value);if(!/^\d{10}$/.test(ced))throw Error('Escribe los 10 dígitos de tu cédula.');
  const r=await porCedula(ced);if(!r.length)throw Error('No encontramos esa cédula. Si acabas de registrarte, espera la aprobación de tu coordinador.');
  decir();login.hidden=true;vista.hidden=false;vista.replaceChildren(...r.map(mostrar),boton('Consultar otra cédula',()=>{vista.replaceChildren();vista.hidden=true;login.hidden=false;c.value='';c.focus()}));scrollTo(0,0);
}catch(x){decir(mensaje(x),'error')}finally{b.disabled=false}};
login.replaceChildren(f);login.hidden=false;
