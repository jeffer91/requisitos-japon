import {db,doc,getDocFromServer,setDoc,serverTimestamp} from '../core/firebase.js';
import {cedula,cedulaValida,limpio,correoValido,celular,celularValido,nuevoCodigo,derivar} from '../core/texto.js';
import {h,campo,boton,decir,mensaje} from '../core/ui.js';
const vista=document.getElementById('vista'),id=new URLSearchParams(location.search).get('c')||'';vista.hidden=false;
const parar=t=>vista.replaceChildren(h('h2',{},'Registro no disponible'),h('p',{},t));
async function iniciar(){
  if(!/^[A-Za-z0-9]{20}$/.test(id))return parar('Escanea el código QR que te dio tu docente.');
  const s=await getDocFromServer(doc(db,'requisitos_cursos',id));const c=s.data();
  if(!c||c.activo!==true||c.cierra.toMillis()<Date.now())return parar('Este registro ya se cerró. Pide a tu docente un QR vigente.');
  const e={cedula:h('input',{inputMode:'numeric',autocomplete:'off',required:true,maxLength:13}),apellidos:h('input',{autocomplete:'family-name',required:true,maxLength:60}),nombres:h('input',{autocomplete:'given-name',required:true,maxLength:59}),correo:h('input',{type:'email',autocomplete:'email',required:true}),celular:h('input',{type:'tel',autocomplete:'tel',required:true})};
  const si=h('input',{type:'checkbox',required:true}),b=h('button',{type:'submit',className:'principal'},'Enviar registro');
  const f=h('form',{},h('h2',{},c.nombre),h('p',{},[c.carrera,c.periodo,c.sede,c.modalidad].join(' · ')),h('p',{className:'tenue'},'¿No es tu curso? No continúes y avisa a tu docente.'),campo('Cédula',e.cedula),campo('Apellidos',e.apellidos),campo('Nombres',e.nombres),campo('Correo',e.correo),campo('Celular',e.celular),h('label',{className:'marca'},si,'Autorizo al Universitario Japón a usar estos datos para gestionar mi proceso de titulación.'),b);
  f.onsubmit=async ev=>{ev.preventDefault();b.disabled=true;decir('Enviando…');try{
    const ced=cedula(e.cedula.value),correo=e.correo.value.trim().toLowerCase(),cel=celular(e.celular.value),nombre=limpio(e.apellidos.value+' '+e.nombres.value).toUpperCase();
    if(!cedulaValida(ced))throw Error('La cédula no es válida. Revisa los 10 dígitos.');if(!correoValido(correo))throw Error('Revisa el correo.');if(!celularValido(cel))throw Error('Revisa el celular.');
    const codigo=nuevoCodigo(),k=await derivar(ced,codigo);
    try{await setDoc(doc(db,'requisitos_registros',id+'_'+ced),{curso:id,cedula:ced,nombre,correo,celular:cel,carrera:c.carrera,periodo:c.periodo,sede:c.sede,modalidad:c.modalidad,alta:k.id,consentimiento:true,estado:'Pendiente',fecha:serverTimestamp()})}
    catch(x){if(x.code==='permission-denied')throw Error('No se pudo registrar: esta cédula ya fue registrada en este curso, o el registro se cerró. Avisa a tu docente.');throw x}
    decir();vista.replaceChildren(h('h2',{},'¡Listo! Guarda tu código'),h('p',{},'Usuario: ',h('strong',{},ced)),h('p',{className:'codigo'},codigo),h('p',{},h('strong',{},'Haz una captura de pantalla ahora.'),' No se vuelve a mostrar.'),h('p',{},'Servirá para entrar a tu portal cuando tu coordinador apruebe el registro.'),boton('Copiar código',async()=>{await navigator.clipboard.writeText('Portal de titulación\nUsuario: '+ced+'\nCódigo: '+codigo+'\n'+new URL('../estudiantes/',location.href));decir('Copiado.','ok')}),h('p',{},h('a',{href:'../estudiantes/'},'Ir a mi portal')));
  }catch(x){decir(mensaje(x),'error')}finally{b.disabled=false}};
  vista.replaceChildren(f);
}
iniciar().catch(e=>{parar('No se pudo abrir el registro. Revisa tu internet y vuelve a escanear el QR.');decir(mensaje(e),'error')});
