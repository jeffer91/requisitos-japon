import {db,doc,collection,query,where,orderBy,limit,startAfter,getDocsFromServer,getDocFromServer,getCountFromServer,writeBatch,updateDoc,documentId,deleteField,serverTimestamp} from './core/firebase.js';
import {acceso} from './core/cuentas.js';
import {requisitos,requisito,situacion,situaciones,estados,estadoDe,completo,areas,modalidades,requisitosIniciales} from './core/catalogo.js';
import {expedientes,expediente,listas,guardarListas,cambiarEstado,renovarCodigo,nota,cuentaEstudiante} from './core/datos.js';
import {norm,limpio,leerFilas,idExpediente,nuevoCodigo,derivar,usuarioLimpio} from './core/texto.js';
import {h,boton,campo,selector,tabla,etiqueta,fecha,decir,mostrarCodigo} from './core/ui.js';
import {sincronizar} from './sincronia.js';
import {menu} from './core/menu.js';
import {vistaCursos} from './coordinacion/modulo.js';
const nav=document.getElementById('nav'),vista=document.getElementById('vista');let cuenta,l;
const filas=s=>s.docs.map(d=>({id:d.id,...d.data()})),exps=()=>collection(db,'requisitos_expedientes');
const PORTALES={estudiantes:'Estudiantes',coordinacion:'Coordinación',...areas};
let xlsx;const cargarXLSX=()=>xlsx??=new Promise((ok,no)=>{const s=h('script',{src:new URL('./vendor/xlsx.full.min.js',import.meta.url).href,onload:()=>ok(globalThis.XLSX),onerror:()=>{xlsx=null;no(Error('No se pudo cargar el lector de Excel.'))}});document.head.append(s)});
async function descargar(nombre,hoja){const X=await cargarXLSX(),w=X.utils.book_new(),s=X.utils.json_to_sheet(hoja);X.utils.book_append_sheet(w,s,'Datos');X.writeFile(w,nombre)}

function portales(){vista.replaceChildren(h('h2',{},'Portales'),h('p',{},'Comparte con cada área su enlace. Tú puedes entrar a los departamentales con tu mismo código.'),tabla(['Portal','Enlace'],Object.entries(PORTALES).map(([p,n])=>{const u=new URL('./'+p+'/',import.meta.url).href;return [n,h('a',{href:u},u)]})))}

async function traer(forzar){
  try{const x=await sincronizar(cuenta,l,{forzar,avance:t=>decir(t)});l=x.listas;
    if(x.creados||forzar)decir((x.creados?x.creados+' estudiantes traídos de Firebase.':'No hay estudiantes nuevos en Firebase.')+(x.omitidos.length?' '+x.omitidos.length+' no se trajeron porque les falta nombre o carrera: '+x.omitidos.slice(0,10).join(', '):''),x.omitidos.length?'info':'ok');
  }catch(e){if(e.code!=='permission-denied')throw e;decir('Para traer a los estudiantes que ya están en Firebase, publica las reglas nuevas.','error')}
}
async function estudiantes(forzar=false){
  await traer(forzar===true);const total=(await getCountFromServer(query(exps()))).data().count;
  const t=h('input',{type:'search',placeholder:'Cédula o inicio de «Apellidos Nombres»'}),ca=selector(l.carreras,'','Todas'),pe=selector(l.periodos,'','Todos'),sal=h('div'),mas=boton('Ver más',()=>buscar(true));let cur=null,todas=[];
  async function buscar(sigue){const x=await expedientes({texto:t.value,carrera:ca.value,periodo:pe.value},sigue?cur:null);cur=x.cursor;todas=sigue?todas.concat(x.filas):x.filas;mas.hidden=!cur;sal.replaceChildren(tabla(['Cédula','Nombre','Carrera','Período','Avance',''],todas.map(r=>[r.cedula,r.nombre,r.carrera,r.periodo,requisitos.filter(c=>completo(r,c)).length+' de 12',boton('Abrir',()=>ficha(r.id))])))}
  mas.hidden=true;vista.replaceChildren(h('h2',{},'Estudiantes ('+total+')'),h('div',{className:'linea'},campo('Buscar',t),campo('Carrera',ca),campo('Período',pe),boton('Buscar',()=>buscar(false),'principal')),boton('Generar códigos para quienes no tienen',()=>codigosMasivos(ca.value,pe.value)),boton('Traer nuevos de Firebase',()=>estudiantes(true)),sal,mas);await buscar(false);
}
async function codigosMasivos(carrera,periodo){
  if(!carrera||!periodo)throw Error('Elige primero una carrera y un período.');
  const e=filas(await getDocsFromServer(query(exps(),where('carrera','==',carrera),where('periodo','==',periodo))));
  const c=new Set(filas(await getDocsFromServer(query(collection(db,'requisitos_cuentas'),where('rol','==','estudiante'),where('carrera','==',carrera)))).filter(x=>x.activo).map(x=>x.expediente));
  const sin=e.filter(x=>!c.has(x.id));if(!sin.length){decir('Todos ya tienen código.','ok');return}
  if(!confirm('Se generarán '+sin.length+' códigos y se descargará un Excel. Es la única copia. ¿Continuar?'))return;
  const hoja=[];
  try{for(let i=0;i<sin.length;i+=100){const b=writeBatch(db),lote=[];for(const x of sin.slice(i,i+100)){const codigo=nuevoCodigo(),k=await derivar(x.cedula,codigo);b.set(doc(db,'requisitos_cuentas',k.id),cuentaEstudiante(x,cuenta.usuario));lote.push({Cédula:x.cedula,Nombre:x.nombre,Carrera:x.carrera,Código:codigo});decir('Generando '+(i+lote.length)+' de '+sin.length+'…')}await b.commit();hoja.push(...lote)}}
  finally{if(hoja.length)await descargar('Codigos de estudiantes.xlsx',hoja)}
  decir(hoja.length+' códigos generados. Guarda bien el Excel y bórralo cuando los entregues.','ok');
}
async function ficha(id,volver=()=>estudiantes()){
  const r=await expediente(id);if(!r)throw Error('El expediente ya no existe.');const k=await getDocFromServer(doc(db,'requisitos_contactos',id)),c=k.exists()?k.data():{};
  const guardar=(d,ok)=>async()=>{await updateDoc(doc(db,'requisitos_expedientes',id),{...d,actualizado:serverTimestamp()});await ficha(id,volver);decir(ok,'ok')};
  const cambios=requisitos.flatMap(q=>(q.doble?['area','secretaria']:['secretaria']).map(rol=>{
    const act=estadoDe(r,q.codigo,rol),s=selector(estados,act),n=h('input',{placeholder:'Motivo u observación',maxLength:500});s.ariaLabel=q.nombre+' '+rol;if(act==='Rechazado')nota(id,q.codigo,rol).then(t=>{if(!n.value)n.value=t}).catch(()=>{});
    return [q.orden+'. '+q.nombre,rol==='area'?areas[q.area]:'Secretaría',etiqueta(act),h('div',{className:'linea'},s,n,boton('Guardar',async()=>{if(s.value===act&&!n.value.trim())throw Error('No hay cambios que guardar.');await cambiarEstado(cuenta,id,q.codigo,rol,s.value,n.value);await ficha(id,volver);decir('Guardado.','ok')}))]}));
  vista.replaceChildren(boton('← Volver',volver),h('h2',{},r.nombre),h('p',{},[r.cedula,r.carrera,r.periodo,r.sede,r.modalidad].join(' · ')),h('p',{className:'tenue'},(c.correo||'Sin correo')+' · '+(c.celular||'sin celular')),
    boton('Nuevo código',async()=>{if(!confirm('El código anterior dejará de funcionar. ¿Continuar?'))return;mostrarCodigo(r.nombre,r.cedula,await renovarCodigo(cuenta,r))}),
    h('h3',{},'Modalidad de titulación'),h('p',{},r.modalidadTitulacion?r.modalidadTitulacion+' · '+fecha(r.inscripcion?.fecha):r.habilitado?'Habilitado; aún no elige.':'Inscripción no habilitada.'),
    r.modalidadTitulacion?boton('Anular elección',async()=>{if(!confirm('El estudiante podrá elegir otra vez. ¿Anular «'+r.modalidadTitulacion+'»?'))return;const b=writeBatch(db),hi=doc(collection(db,'requisitos_historial'));b.update(doc(db,'requisitos_expedientes',id),{modalidadTitulacion:deleteField(),inscripcion:deleteField(),ultimo:{codigo:'MODALIDAD',rol:'admin',hist:hi.id},actualizado:serverTimestamp()});b.set(hi,{expediente:id,codigo:'MODALIDAD',rol:'admin',anterior:r.modalidadTitulacion,nuevo:'Anulada',observacion:'',usuario:cuenta.usuario,nombre:cuenta.nombre,fecha:serverTimestamp()});await b.commit();await ficha(id,volver);decir('Elección anulada.','ok')},'peligro'):boton(r.habilitado?'Quitar habilitación':'Habilitar inscripción',guardar({habilitado:!r.habilitado},'Guardado.')),
    h('h3',{},'Requisitos'),tabla(['Requisito','Valida','Estado','Cambiar'],cambios));
}

// Panel de control: cada estudiante con sus 12 requisitos como indicadores pequeños.
const FALTA=['Sin verificar','Pendiente','Rechazado'];
const VER={todos:['Todos',()=>[]],si:['Ya lo tienen',c=>[['requisitos.'+c.codigo+'.secretaria','==','Aprobado']]],
  no:['No lo tienen',c=>[['requisitos.'+c.codigo+'.secretaria','in',FALTA]]],
  area:['Falta que apruebe el área',c=>[['requisitos.'+c.codigo+'.area','in',FALTA]]],
  sec:['Falta solo Secretaría',c=>[['requisitos.'+c.codigo+'.area','==','Aprobado'],['requisitos.'+c.codigo+'.secretaria','in',FALTA]]],
  mal:['Rechazados por el área',c=>[['requisitos.'+c.codigo+'.area','==','Rechazado']]]};
const filtroControl={texto:'',carrera:'',periodo:'',req:'PPP',ver:'todos'};
function indicador(r,c){const k=situacion(r,c),[s,t]=situaciones[k];return h('span',{className:'ind '+k,title:c.nombre+': '+t,role:'img',ariaLabel:c.nombre+': '+t},h('b',{},c.codigo),h('i',{},s))}
async function control(){
  const f=filtroControl,t=h('input',{type:'search',value:f.texto,placeholder:'Cédula o apellidos'}),ca=selector(l.carreras,f.carrera,'Todas'),pe=selector(l.periodos,f.periodo,'Todos'),re=selector(requisitos.map(c=>[c.codigo,c.codigo+' · '+c.nombre]),f.req),ve=h('select');
  const opciones=()=>{const d=requisito(re.value).doble,v=ve.value||f.ver;ve.replaceChildren(...Object.entries(VER).filter(([k])=>d||!['area','sec','mal'].includes(k)).map(([k,[n]])=>h('option',{value:k},n)));ve.value=[...ve.options].some(o=>o.value===v)?v:'todos'};opciones();re.onchange=opciones;
  const resumen=h('div',{className:'resumen'}),lista=h('div'),mas=boton('Ver más',()=>buscar(true)),cuenta=h('p',{className:'tenue'});let cur=null;
  const base=()=>[...(ca.value?[where('carrera','==',ca.value)]:[]),...(pe.value?[where('periodo','==',pe.value)]:[])],contar=async(...x)=>(await getCountFromServer(query(exps(),...base(),...x))).data().count;
  async function totales(){
    const [total,...ns]=await Promise.all([contar(),...requisitos.map(async c=>[await contar(where('requisitos.'+c.codigo+'.secretaria','==','Aprobado')),c.doble?await contar(where('requisitos.'+c.codigo+'.area','==','Aprobado')):null])]);
    resumen.replaceChildren(...requisitos.map((c,i)=>{const [si,area]=ns[i],b=boton('',()=>{re.value=c.codigo;opciones();t.value='';return buscar(false)});b.title=c.nombre;b.dataset.c=c.codigo;b.append(h('b',{},c.codigo),h('span',{},si+' de '+total),h('small',{},area===null?'Sin área':'Área: '+area));return b}));marcar();
  }
  const marcar=()=>{for(const b of resumen.children)b.setAttribute('aria-pressed',b.dataset.c===re.value&&!t.value.trim())};
  async function buscar(sigue){
    Object.assign(f,{texto:t.value,carrera:ca.value,periodo:pe.value,req:re.value,ver:ve.value});const cond=VER[ve.value][1](requisito(re.value));
    const x=await expedientes({texto:f.texto,carrera:f.carrera,periodo:f.periodo,condiciones:cond},sigue?cur:null,50);cur=x.cursor;if(!sigue)lista.replaceChildren();
    lista.append(...x.filas.map(r=>{const n=requisitos.filter(c=>completo(r,c)).length;return h('div',{className:'fila'},h('div',{},h('button',{type:'button',className:'enlace',onclick:()=>ficha(r.id,control).catch(e=>decir(e.message,'error'))},r.nombre),h('small',{},[r.cedula,r.carrera,r.periodo].join(' · '))),h('div',{className:'inds'},requisitos.map(c=>{const i=indicador(r,c);if(!f.texto.trim()&&c.codigo===f.req)i.classList.add('elegido');return i})),h('span',{className:'avance'},n+'/12'))}));
    mas.hidden=!cur;marcar();if(!lista.children.length)lista.append(h('p',{className:'tenue'},'Ningún estudiante cumple ese filtro.'));
    cuenta.textContent=f.texto.trim()?'Resultado de la búsqueda (los demás filtros no se aplican)':requisito(f.req).nombre+' · '+VER[f.ver][0]+': '+await contar(...cond.map(c=>where(...c)))+' estudiantes';
  }
  const ver=boton('Ver',async()=>{await Promise.all([totales(),buscar(false)])},'principal');t.onkeydown=e=>{if(e.key==='Enter')ver.click()};
  vista.replaceChildren(h('h2',{},'Control de requisitos'),h('div',{className:'linea'},campo('Buscar',t),campo('Carrera',ca),campo('Período',pe),campo('Requisito',re),campo('Mostrar',ve),ver),resumen,h('div',{className:'leyenda'},Object.entries(situaciones).map(([k,[s,n]])=>h('span',{},h('span',{className:'ind '+k,'aria-hidden':'true'},h('i',{},s)),n))),cuenta,lista,mas);
  mas.hidden=true;await Promise.all([totales(),buscar(false)]);
}

function carga(){
  const f=h('input',{type:'file',accept:'.xlsx,.xls,.csv'}),sal=h('div');
  vista.replaceChildren(h('h2',{},'Cargar estudiantes'),h('p',{},'Excel o CSV con las columnas cedula, nombre (o apellidos y nombres), carrera, periodo, sede y modalidad. Opcionales: correo y celular. El archivo no se guarda.'),campo('Archivo',f),boton('Revisar',async()=>{
    if(!f.files[0])throw Error('Elige un archivo.');const X=await cargarXLSX(),b=await f.files[0].arrayBuffer();let w;
    if(/\.csv$/i.test(f.files[0].name)){let t;try{t=new TextDecoder('utf-8',{fatal:true}).decode(b)}catch{t=new TextDecoder('windows-1252').decode(b)}w=X.read(t,{type:'string',raw:true})}else w=X.read(b);
    const copia=structuredClone(l),nuevas=[],x=leerFilas(X.utils.sheet_to_json(w.Sheets[w.SheetNames[0]],{header:1,raw:false,defval:''}),copia);
    for(const k of ['carreras','periodos','sedes','modalidades'])for(const v of copia[k])if(!l[k].includes(v))nuevas.push(v);
    sal.replaceChildren(h('h3',{},x.filas.length+' filas listas, '+x.errores.length+' con errores'),x.errores.length?h('div',{},h('p',{},'Estas filas no se cargarán. Corrígelas y vuelve a subir el mismo archivo; no se duplicará nadie.'),tabla(['Fila','Cédula','Problema'],x.errores.slice(0,100).map(e=>[e.fila,e.cedula,e.motivo]))):'',nuevas.length?h('p',{},'Valores nuevos que se agregarán a las listas: '+nuevas.join(', ')+'. Si alguno está mal escrito, corrígelo antes.'):'',x.filas.length?boton('Cargar '+x.filas.length+' estudiantes',async()=>{if(!confirm('¿Cargar '+x.filas.length+' estudiantes?'))return;const n=await importar(x.filas,copia);sal.replaceChildren(h('p',{},n.creados+' creados y '+n.actualizados+' actualizados.'),boton('Ir a estudiantes para generar códigos',()=>ir('Estudiantes')));decir('Carga terminada.','ok')},'principal'):'',tabla(['Cédula','Nombre','Carrera','Período'],x.filas.slice(0,25).map(y=>[y.cedula,y.nombre,y.carrera,y.periodo])));
  },'principal'),sal);
}
// Repetible: los existentes solo actualizan datos personales, nunca requisitos ni inscripción.
async function importar(lista,copia){
  await guardarListas(copia);l=copia;let creados=0,actualizados=0;
  for(let i=0;i<lista.length;i+=30){
    const lote=await Promise.all(lista.slice(i,i+30).map(async x=>({...x,id:await idExpediente(x.cedula,x.carrera,x.periodo)})));
    const hay=new Set((await getDocsFromServer(query(exps(),where(documentId(),'in',lote.map(x=>x.id))))).docs.map(d=>d.id)),b=writeBatch(db),ahora=serverTimestamp();
    for(const {id,correo,celular,...x} of lote){
      const ref=doc(db,'requisitos_expedientes',id);
      if(hay.has(id)){b.update(ref,{nombre:x.nombre,busca:norm(x.nombre),sede:x.sede,modalidad:x.modalidad,actualizado:ahora});actualizados++}
      else{b.set(ref,{...x,busca:norm(x.nombre),requisitos:requisitosIniciales(),habilitado:false,origen:'excel',creado:ahora,actualizado:ahora,por:cuenta.usuario});creados++}
      if(correo||celular)b.set(doc(db,'requisitos_contactos',id),{...(correo&&{correo}),...(celular&&{celular}),actualizado:ahora,por:cuenta.usuario},{merge:true});
    }
    await b.commit();decir('Cargando '+Math.min(i+30,lista.length)+' de '+lista.length+'…');
  }
  return {creados,actualizados};
}

function inscripciones(){
  const ca=selector(l.carreras,'','Elige'),pe=selector(l.periodos,'','Elige'),sal=h('div');
  const leer=async()=>{if(!ca.value||!pe.value)throw Error('Elige una carrera y un período.');return filas(await getDocsFromServer(query(exps(),where('carrera','==',ca.value),where('periodo','==',pe.value)))).sort((a,b)=>a.busca<b.busca?-1:1)};
  const ver=async()=>{const r=await leer(),sin=r.filter(x=>!x.habilitado&&!x.modalidadTitulacion);sal.replaceChildren(h('p',{},r.length+' estudiantes: '+r.filter(x=>x.modalidadTitulacion).length+' inscritos, '+sin.length+' sin habilitar.'),sin.length?boton('Habilitar a los '+sin.length,async()=>{if(!confirm('¿Habilitar la inscripción de '+sin.length+' estudiantes?'))return;for(let i=0;i<sin.length;i+=400){const b=writeBatch(db);sin.slice(i,i+400).forEach(x=>b.update(doc(db,'requisitos_expedientes',x.id),{habilitado:true,actualizado:serverTimestamp()}));await b.commit()}await ver();decir('Habilitados.','ok')},'principal'):'',tabla(['Cédula','Nombre','Modalidad de titulación',''],r.map(x=>[x.cedula,x.nombre,x.modalidadTitulacion||(x.habilitado?'Habilitado, sin elegir':'No habilitado'),boton('Abrir',()=>ficha(x.id))])))};
  vista.replaceChildren(h('h2',{},'Inscripciones'),h('div',{className:'linea'},campo('Carrera',ca),campo('Período',pe),boton('Consultar',ver,'principal')),sal);
}

async function usuarios(){
  const us=filas(await getDocsFromServer(query(collection(db,'requisitos_cuentas'),where('rol','in',['admin','area','coordinador'])))).sort((a,b)=>b.activo-a.activo||(a.nombre<b.nombre?-1:1));
  const n=h('input',{maxLength:120}),u=h('input',{maxLength:40,autocapitalize:'none',placeholder:'Ej.: mperez'}),rol=selector([['area','Departamento'],['coordinador','Coordinador de carrera'],['admin','Administrador']],'area'),ar=campo('Área',selector(Object.entries(areas),'practicas')),cs=h('select',{multiple:true,size:6},l.carreras.map(c=>h('option',{value:c},c))),cc=campo('Carreras (mantén Ctrl para elegir varias)',cs);
  const ajustar=()=>{ar.hidden=rol.value!=='area';cc.hidden=rol.value!=='coordinador'};rol.onchange=ajustar;ajustar();
  const datos=()=>rol.value==='area'?{area:ar.querySelector('select').value}:rol.value==='coordinador'?{carreras:[...cs.selectedOptions].map(o=>o.value)}:{};
  const emitir=async(d,vieja)=>{const codigo=nuevoCodigo(12),k=await derivar(d.usuario,codigo),b=writeBatch(db);b.set(doc(db,'requisitos_cuentas',k.id),{...d,activo:true,creado:serverTimestamp(),por:cuenta.usuario});if(vieja)b.update(doc(db,'requisitos_cuentas',vieja),{activo:false,actualizado:serverTimestamp()});await b.commit();await usuarios();mostrarCodigo(d.nombre,d.usuario,codigo)};
  vista.replaceChildren(h('h2',{},'Usuarios del personal'),h('details',{open:!us.some(x=>x.rol!=='admin')},h('summary',{},'Crear usuario'),campo('Nombre completo',n),campo('Usuario',u),campo('Tipo',rol),ar,cc,boton('Crear y mostrar código',async()=>{
    const d={usuario:usuarioLimpio(u.value),nombre:limpio(n.value),rol:rol.value,...datos()};if(!d.nombre||d.usuario.length<3)throw Error('Escribe el nombre y un usuario de al menos 3 letras.');if(/^\d+$/.test(d.usuario)||d.usuario==='administrador')throw Error('Ese usuario está reservado.');if(d.carreras&&!d.carreras.length)throw Error('Elige al menos una carrera.');if(us.some(x=>x.activo&&x.usuario===d.usuario))throw Error('Ese usuario ya existe.');await emitir(d);
  },'principal')),tabla(['Nombre','Usuario','Acceso','Estado',''],us.map(x=>[x.nombre,x.usuario,x.rol==='area'?areas[x.area]:x.rol==='coordinador'?x.carreras.join(', '):'Administrador',x.activo?'Activo':'Inactivo',x.id===cuenta.id||x.usuario==='administrador'||!x.activo?'':h('div',{},boton('Nuevo código',async()=>{if(!confirm('El código anterior de '+x.nombre+' dejará de funcionar. ¿Continuar?'))return;await emitir({usuario:x.usuario,nombre:x.nombre,rol:x.rol,...(x.area&&{area:x.area}),...(x.carreras&&{carreras:x.carreras})},x.id)}),boton('Desactivar',async()=>{if(!confirm('¿Quitar el acceso a '+x.nombre+'?'))return;await updateDoc(doc(db,'requisitos_cuentas',x.id),{activo:false,actualizado:serverTimestamp()});await usuarios()},'peligro'))])));
}

function estadisticas(){
  const ca=selector(l.carreras,'','Todas'),pe=selector(l.periodos,'','Todos'),sal=h('div');
  vista.replaceChildren(h('h2',{},'Estadísticas'),h('div',{className:'linea'},campo('Carrera',ca),campo('Período',pe),boton('Calcular',async()=>{
    const f=[...(ca.value?[where('carrera','==',ca.value)]:[]),...(pe.value?[where('periodo','==',pe.value)]:[])],n=async(...x)=>(await getCountFromServer(query(exps(),...f,...x))).data().count;
    const total=await n(),mo=await Promise.all(modalidades.map(m=>n(where('modalidadTitulacion','==',m)))),re=await Promise.all(requisitos.map(q=>n(where('requisitos.'+q.codigo+'.secretaria','==','Aprobado'))));const pc=x=>total?x+' ('+Math.round(100*x/total)+' %)':'0';
    sal.replaceChildren(h('h3',{},total+' estudiantes'),tabla(['Modalidad de titulación','Estudiantes'],[...modalidades.map((m,i)=>[m,pc(mo[i])]),['Sin elegir',pc(total-mo.reduce((a,b)=>a+b,0))]]),h('h3',{},'Requisitos completos'),tabla(['Requisito','Completos','Faltan'],requisitos.map((q,i)=>[q.nombre,pc(re[i]),total-re[i]])));
  },'principal')),sal);
}
function historial(){
  const t=h('input',{inputMode:'numeric',placeholder:'Cédula (vacío: últimos cambios)'}),sal=h('div');let cur=null;const mas=boton('Ver más',()=>ver(true));let todo=[];
  async function ver(sigue){
    const ced=t.value.trim();if(ced){const e=await expedientes({texto:ced});if(!e.filas.length||!/^\d+$/.test(ced))throw Error('No hay un estudiante con esa cédula.');todo=[];for(const x of e.filas)todo.push(...filas(await getDocsFromServer(query(collection(db,'requisitos_historial'),where('expediente','==',x.id)))));todo.sort((a,b)=>b.fecha.toMillis()-a.fecha.toMillis());cur=null}
    else{const s=await getDocsFromServer(query(collection(db,'requisitos_historial'),orderBy('fecha','desc'),...(sigue&&cur?[startAfter(cur)]:[]),limit(50)));todo=sigue?todo.concat(filas(s)):filas(s);cur=s.docs.length===50?s.docs.at(-1):null}
    mas.hidden=!cur;sal.replaceChildren(tabla(['Fecha','Cédula','Requisito','Cambio','Quién','Observación'],todo.map(x=>[fecha(x.fecha),x.expediente.split('-')[0],x.codigo+(x.rol==='area'?' · Área':x.rol==='secretaria'?' · Secretaría':''),x.anterior+' → '+x.nuevo,x.nombre+' ('+x.usuario+')',x.observacion])));
  }
  mas.hidden=true;vista.replaceChildren(h('h2',{},'Historial'),h('div',{className:'linea'},campo('Buscar por cédula',t),boton('Consultar',()=>ver(false),'principal')),sal,mas);return ver(false);
}
function configuracion(){
  const c={};for(const [k,n] of [['carreras','Carreras'],['periodos','Períodos'],['sedes','Sedes'],['modalidades','Modalidades de estudios']])c[k]=[n,h('textarea',{rows:5,value:l[k].join('\n')})];
  vista.replaceChildren(h('h2',{},'Configuración'),h('p',{className:'tenue'},'Un valor por línea. El Excel las completa solo. Cambiar un nombre aquí no modifica a los estudiantes ya cargados.'),...Object.values(c).map(([n,t])=>campo(n,t)),boton('Guardar listas',async()=>{const x={};for(const k in c){const v=c[k][1].value.split('\n').map(limpio).filter(Boolean);x[k]=v.filter((a,i)=>v.findIndex(b=>norm(a)===norm(b))===i)}await guardarListas(x);l=x;configuracion();decir('Listas guardadas.','ok')},'principal'),h('h3',{},'Requisitos'),tabla(['N.º','Requisito','Etapa','Valida'],requisitos.map(q=>[q.orden,q.nombre,q.etapa,q.doble?areas[q.area]+' y Secretaría':'Secretaría'])));
}
let ir;
acceso({nodo:document.getElementById('login'),titulo:'Acceso de administración',aceptar:c=>c.rol==='admin',async alEntrar(c,salir){
  cuenta=c;l=await listas();vista.hidden=false;
  ir=menu({nav,cuenta,salir,cargando:()=>vista.replaceChildren(h('p',{className:'tenue'},'Cargando…')),grupos:[
    ['Estudiantes',[['Estudiantes','estudiantes',estudiantes],['Cargar Excel','excel',carga],['Registro por QR','qr',()=>vistaCursos(vista,cuenta)],['Inscripciones','inscripciones',inscripciones]]],
    ['Seguimiento',[['Requisitos','control',control],['Estadísticas','estadisticas',estadisticas],['Historial','historial',historial]]],
    ['Administración',[['Usuarios','usuarios',usuarios],['Portales','portales',portales],['Configuración','configuracion',configuracion]]]
  ]});
  await ir('Estudiantes');
}});
