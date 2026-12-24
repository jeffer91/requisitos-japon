// Consulta con la cédula. Solo lectura: aquí no se puede cambiar nada.
import {requisitos,completo,estadoDe,textoSecretaria,situacion,situaciones,areas} from '../core/catalogo.js';
import {porCedula} from '../core/datos.js';
import {cedula as limpiar} from '../core/texto.js';
import {h,boton,campo,decir,mensaje} from '../core/ui.js';
const login=document.getElementById('login'),vista=document.getElementById('vista');
function mostrar(r){
  const n=requisitos.filter(c=>completo(r,c)).length,s=h('section',{},h('h2',{},r.nombre),h('small',{},[r.carrera,r.periodo,r.sede].join(' · ')),h('p',{},n+' de '+requisitos.length+' completos'),h('progress',{max:requisitos.length,value:n,ariaLabel:'Avance'}),h('p',{},'Modalidad de titulación: ',h('strong',{},r.modalidadTitulacion||'aún sin registrar. Consulta en Titulación.')));let etapa='';
  for(const c of requisitos){
    if(c.etapa!==etapa)s.append(h('h3',{},etapa=c.etapa));const k=situacion(r,c),mal=['area','secretaria'].filter(x=>(x==='secretaria'||c.doble)&&estadoDe(r,c.codigo,x)==='Rechazado').map(x=>x==='area'?areas[c.area]:'Secretaría');
    s.append(h('div',{className:'consulta'},h('span',{className:'ind '+k,'aria-hidden':'true'},h('i',{},situaciones[k][0])),h('div',{},h('strong',{},c.nombre),h('small',{},(c.doble?areas[c.area]+': '+estadoDe(r,c.codigo,'area')+' · ':'')+'Secretaría: '+textoSecretaria(r,c)),mal.length?h('p',{},'Acércate a '+mal.join(' y a ')+' para conocer el motivo.'):'')));
  }
  return s;
}
const c=h('input',{inputMode:'numeric',autocomplete:'off',name:'consulta-cedula',maxLength:13,required:true}),b=h('button',{type:'submit',className:'principal'},'Consultar');
const f=h('form',{},h('h2',{},'Consulta tus requisitos'),campo('Número de cédula',c),b);
f.onsubmit=async e=>{e.preventDefault();b.disabled=true;decir('Consultando…');try{
  const ced=limpiar(c.value);if(!/^\d{10}$/.test(ced))throw Error('Escribe los 10 dígitos de tu cédula.');
  const r=await porCedula(ced);if(!r.length)throw Error('No encontramos esa cédula. Si acabas de registrarte, espera la aprobación de tu coordinador.');
  decir();login.hidden=true;vista.hidden=false;vista.className='limpia';vista.replaceChildren(...r.map(mostrar),boton('Consultar otra cédula',()=>{vista.replaceChildren();vista.hidden=true;login.hidden=false;c.value='';c.focus()}));scrollTo(0,0);
}catch(x){decir(mensaje(x),'error')}finally{b.disabled=false}};
login.replaceChildren(f);login.hidden=false;
