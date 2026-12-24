import {acceso} from '../core/cuentas.js';
import {db,doc,runTransaction,serverTimestamp} from '../core/firebase.js';
import {requisitos,modalidades,completo,estadoDe} from '../core/catalogo.js';
import {expediente,nota} from '../core/datos.js';
import {h,boton,decir,etiqueta,fecha} from '../core/ui.js';
const nav=document.getElementById('nav'),vista=document.getElementById('vista');let cuenta,data,tab='requisitos';
async function cargar(){data=await expediente(cuenta.expediente);if(!data)throw Error('Tu expediente no está disponible. Contacta con Titulación.');await render()}
async function render(){
  for(const b of nav.children)b.setAttribute('aria-current',b.dataset.tab===tab?'page':'false');
  vista.replaceChildren(h('h2',{},data.nombre),h('small',{},[data.carrera,data.periodo,data.sede].join(' · ')));
  tab==='modalidad'?modalidad():await misRequisitos();
}
async function misRequisitos(){
  const n=requisitos.filter(c=>completo(data,c)).length;vista.append(h('p',{},n+' de '+requisitos.length+' completos'),h('progress',{max:requisitos.length,value:n}));let etapa='';
  for(const c of requisitos){
    if(c.etapa!==etapa)vista.append(h('h3',{},etapa=c.etapa));
    const caja=h('div',{className:'req'},h('strong',{},c.orden+'. '+c.nombre+' '),etiqueta(completo(data,c)?'Aprobado':[estadoDe(data,c.codigo,'area'),estadoDe(data,c.codigo,'secretaria')].includes('Rechazado')?'Rechazado':'Pendiente'));
    if(c.doble)caja.append(h('small',{},'Área: '+estadoDe(data,c.codigo,'area')));caja.append(h('small',{},'Secretaría: '+estadoDe(data,c.codigo,'secretaria')));vista.append(caja);
    for(const rol of ['area','secretaria'])if((rol==='secretaria'||c.doble)&&estadoDe(data,c.codigo,rol)==='Rechazado')nota(data.id,c.codigo,rol).then(t=>caja.append(h('p',{},'Motivo: '+t))).catch(()=>{});
  }
}
function modalidad(){
  if(data.modalidadTitulacion){vista.append(h('h3',{},'Tu modalidad: '+data.modalidadTitulacion),h('p',{className:'tenue'},'Registrada el '+fecha(data.inscripcion?.fecha)+'. Es definitiva; si hay un error, contacta con Titulación.'));return}
  if(data.habilitado!==true){vista.append(h('p',{},'Tu inscripción todavía no está habilitada. Titulación te avisará.'));return}
  let elegida='';const acepto=h('input',{type:'checkbox'}),activar=()=>{ok.disabled=!(elegida&&acepto.checked)};acepto.onchange=activar;
  const ok=boton('Confirmar definitivamente',async()=>{
    if(!confirm('¿Confirmas definitivamente «'+elegida+'»?'))return;const ref=doc(db,'requisitos_expedientes',data.id);
    await runTransaction(db,async tx=>{const s=await tx.get(ref),d=s.data();if(!s.exists()||d.habilitado!==true||d.modalidadTitulacion)throw Error('La inscripción ya no está disponible.');tx.update(ref,{modalidadTitulacion:elegida,inscripcion:{estado:'Confirmada',aceptaCondiciones:true,versionCondiciones:'1.0',fecha:serverTimestamp()}})});
    await cargar();decir('Inscripción registrada.','ok');
  },'principal');
  vista.append(h('h3',{},'Elige tu modalidad'),...modalidades.map(m=>h('label',{className:'marca'},h('input',{type:'radio',name:'m',onchange:()=>{elegida=m;activar()}}),m)),h('label',{className:'marca'},acepto,'Comprendo que mi elección es definitiva y no podré cambiarla por mi cuenta.'),ok);ok.disabled=true;
}
acceso({nodo:document.getElementById('login'),titulo:'Entrar',ayuda:'Usa tu cédula y el código personal que recibiste.',usuario:'Cédula',aceptar:c=>c.rol==='estudiante',async alEntrar(c,salir){
  cuenta=c;nav.hidden=vista.hidden=false;
  const t=(id,txt)=>{const b=boton(txt,()=>{tab=id;return render()});b.dataset.tab=id;return b};
  nav.replaceChildren(t('requisitos','Mis requisitos'),t('modalidad','Mi modalidad'),boton('Actualizar',cargar),boton('Salir',salir));await cargar();
}});
