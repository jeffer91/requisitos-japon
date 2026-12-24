// Cursos con QR y aprobación de registros. Lo usan Coordinación y Administración.
import {db,doc,collection,query,where,getDocsFromServer,getDocFromServer,writeBatch,setDoc,updateDoc,deleteDoc,serverTimestamp,Timestamp} from '../core/firebase.js';
import {requisitosIniciales} from '../core/catalogo.js';
import {claveCarrera} from '../core/carreras.js';
import {porCedula,indexar,listas,planes} from '../core/datos.js';
import {idExpediente,norm} from '../core/texto.js';
import {h,boton,campo,selector,tabla,etiqueta,fecha,decir} from '../core/ui.js';
import qrcode from '../vendor/qrcode.mjs';
const filas=s=>s.docs.map(d=>({id:d.id,...d.data()}));
export const enlace=id=>new URL('../registro/?c='+id,import.meta.url).href;
function verQR(c){
  const q=qrcode(0,'M');q.addData(enlace(c.id));q.make();const img=h('div',{className:'qr'});img.innerHTML=q.createSvgTag({cellSize:6,margin:4,scalable:true}); // SVG generado aquí, sin texto de usuarios
  const d=h('dialog',{},h('h3',{},c.nombre),h('p',{},[c.carrera,c.periodo,c.sede,c.modalidad].join(' · ')),img,h('p',{},'Escanéalo para registrarte. Cierra: '+fecha(c.cierra)),boton('Copiar enlace',async()=>{await navigator.clipboard.writeText(enlace(c.id));decir('Enlace copiado.','ok')}),boton('Imprimir',()=>print()),boton('Cerrar',()=>{d.close();d.remove()},'principal'));document.body.append(d);d.showModal();
}
// Compara un registro con la base antes de aprobarlo.
export async function comparar(r){
  // Se busca por cédula: el id de un expediente no cambia aunque la carrera se renombre.
  const suyos=await porCedula(r.cedula),e=suyos.find(x=>claveCarrera(x.carrera)===claveCarrera(r.carrera)&&norm(x.periodo)===norm(r.periodo)),id=e?.id||await idExpediente(r.cedula,r.carrera,r.periodo);
  if(e){
    if(norm(e.nombre)!==norm(r.nombre))return {id,e,tipo:'Por revisar',motivo:'En la base consta como '+e.nombre};
    return {id,e,tipo:'Ya está',motivo:'Se completan sus datos de contacto'};
  }
  const otros=suyos;if(otros.length)return {id,tipo:'Por revisar',motivo:'También consta en '+otros.map(o=>o.carrera+' ('+o.periodo+')').join(', ')};
  return {id,tipo:'Nuevo',motivo:'No estaba en la lista'};
}
export async function aprobar(cuenta,r){
  const x=await comparar(r),b=writeBatch(db),ref=doc(db,'requisitos_expedientes',x.id),ahora=serverTimestamp();
  // Quien se registra por QR entra al primer plan en revisión; si no hay, al período de su curso.
  const plan=x.e?.proceso||(await planes()).find(p=>p.activo)?.nombre||r.periodo;
  if(x.e)b.update(ref,{...(norm(x.e.nombre)!==norm(r.nombre)&&{nombre:r.nombre,busca:norm(r.nombre)}),proceso:plan,'tocado.lista':ahora,actualizado:ahora});
  else b.set(ref,{cedula:r.cedula,nombre:r.nombre,busca:norm(r.nombre),carrera:r.carrera,periodo:r.periodo,sede:r.sede,modalidad:r.modalidad,proceso:plan,tocado:{lista:ahora},requisitos:requisitosIniciales(),habilitado:false,origen:'qr',creado:ahora,actualizado:ahora,por:cuenta.usuario});
  b.set(doc(db,'requisitos_contactos',x.id),{correo:r.correo,celular:r.celular,actualizado:ahora,por:cuenta.usuario});
  indexar(b,r.cedula,x.id);
  b.update(doc(db,'requisitos_registros',r.id),{estado:'Aprobado',revisadoPor:cuenta.usuario,revisado:ahora});await b.commit();
}
export async function vistaCursos(nodo,cuenta){
  const l=await listas(),carreras=cuenta.rol==='admin'?l.carreras:cuenta.carreras;
  if(!carreras.length){nodo.replaceChildren(h('p',{},'Todavía no hay carreras. Carga primero el Excel de estudiantes.'));return}
  const cuerpo=h('div'),filtro=selector(carreras,carreras[0]);filtro.onchange=()=>ver().catch(e=>decir(e.message,'error'));
  const n={nombre:h('input',{placeholder:'Ej.: Quinto A',maxLength:80,required:true}),docente:h('input',{maxLength:120,required:true}),periodo:selector(l.periodos,l.periodos.at(-1)),sede:selector(l.sedes,l.sedes[0]),modalidad:selector(l.modalidades,l.modalidades[0]),dias:h('input',{type:'number',min:1,max:60,value:7})};
  const crear=h('details',{},h('summary',{},'Crear un QR nuevo'),h('div',{className:'linea'},campo('Curso o paralelo',n.nombre),campo('Docente',n.docente),campo('Período',n.periodo),campo('Sede',n.sede),campo('Modalidad de estudios',n.modalidad),campo('Días abierto',n.dias)),boton('Crear QR',async()=>{
    const dias=+n.dias.value;if(!n.nombre.value.trim()||!n.docente.value.trim())throw Error('Escribe el curso y el docente.');if(!(dias>=1&&dias<=60))throw Error('Los días deben estar entre 1 y 60.');
    const ref=doc(collection(db,'requisitos_cursos')),c={nombre:n.nombre.value.trim(),docente:n.docente.value.trim(),carrera:filtro.value,periodo:n.periodo.value,sede:n.sede.value,modalidad:n.modalidad.value,activo:true,cierra:Timestamp.fromMillis(Date.now()+dias*864e5),por:cuenta.usuario,creado:serverTimestamp()};
    await setDoc(ref,c);await ver();verQR({id:ref.id,...c});
  },'principal'));
  async function ver(){
    const cs=filas(await getDocsFromServer(query(collection(db,'requisitos_cursos'),where('carrera','==',filtro.value)))).sort((a,b)=>b.creado.toMillis()-a.creado.toMillis());
    cuerpo.replaceChildren(tabla(['Curso','Docente','Período','Cierra',''],cs.map(c=>{const abierto=c.activo&&c.cierra.toMillis()>Date.now();return [c.nombre,c.docente,c.periodo,abierto?fecha(c.cierra):'Cerrado',h('div',{},boton('Registros',()=>registros(c)),boton('Ver QR',()=>verQR(c)),boton(abierto?'Cerrar registro':'Reabrir 7 días',async()=>{await updateDoc(doc(db,'requisitos_cursos',c.id),abierto?{activo:false}:{activo:true,cierra:Timestamp.fromMillis(Date.now()+7*864e5)});await ver()}))]}),'Aún no hay cursos en esta carrera.'));
  }
  async function registros(c){
    const rs=filas(await getDocsFromServer(query(collection(db,'requisitos_registros'),where('carrera','==',c.carrera),where('curso','==',c.id)))).sort((a,b)=>a.nombre<b.nombre?-1:1);
    const pend=rs.filter(r=>r.estado==='Pendiente');for(const r of pend)r.cmp=await comparar(r);
    const listos=pend.filter(r=>r.cmp.tipo!=='Por revisar');
    cuerpo.replaceChildren(boton('← Volver a cursos',ver),h('h3',{},c.nombre+' · '+c.docente),h('p',{},rs.length+' registrados, '+pend.length+' por aprobar.'),listos.length?boton('Aprobar los '+listos.length+' sin observaciones',async()=>{if(!confirm('¿Aprobar '+listos.length+' registros? Compara antes con la lista del docente.'))return;let k=0;try{for(const r of listos){await aprobar(cuenta,r);decir('Aprobados '+ ++k+' de '+listos.length)}}finally{await registros(c)}decir(k+' aprobados. Ya pueden consultar con su cédula.','ok')},'principal'):null,
      tabla(['Cédula','Nombre','Contacto','Resultado',''],rs.map(r=>[r.cedula,r.nombre,h('div',{},r.correo,h('small',{},r.celular)),r.cmp?h('div',{},etiqueta(r.cmp.tipo),h('small',{},r.cmp.motivo)):etiqueta(r.estado),r.estado==='Pendiente'?h('div',{},boton('Aprobar',async()=>{if(r.cmp.tipo==='Por revisar'&&!confirm(r.cmp.motivo+'. ¿Confirmaste la identidad de '+r.nombre+'?'))return;await aprobar(cuenta,r);await registros(c);decir('Aprobado. Ya puede consultar con su cédula.','ok')}),boton('Rechazar',async()=>{if(!confirm('¿Eliminar este registro? La persona podrá registrarse otra vez mientras el QR siga abierto.'))return;await deleteDoc(doc(db,'requisitos_registros',r.id));await registros(c)},'peligro')):'']),'Nadie se ha registrado todavía.'));
  }
  nodo.replaceChildren(h('h2',{},'Registro por QR'),campo('Carrera',filtro),crear,cuerpo);await ver();
}
