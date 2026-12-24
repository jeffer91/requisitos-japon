import {db,doc,collection,query,where,orderBy,limit,startAfter,getDocsFromServer,getDocFromServer,writeBatch,updateDoc,deleteField,serverTimestamp} from './core/firebase.js';
import {acceso} from './core/cuentas.js';
import {requisitos,requisito,situacion,situaciones,estados,estadoDe,completo,porRevisar,textoSecretaria,areas,modalidades,requisitosIniciales} from './core/catalogo.js';
import {expedientes,expediente,listas,guardarListas,cambiarEstado,nota,indexar} from './core/datos.js';
import {norm,limpio,leerFilas,idExpediente,nuevoCodigo,derivar,usuarioLimpio} from './core/texto.js';
import {h,boton,campo,selector,tabla,etiqueta,fecha,decir,mostrarCodigo} from './core/ui.js';
import {copia} from './core/copia.js';
import {sincronizar} from './sincronia.js';
import {menu} from './core/menu.js';
import {vistaCursos} from './coordinacion/modulo.js';
const nav=document.getElementById('nav'),vista=document.getElementById('vista');let cuenta,l;
const filas=s=>s.docs.map(d=>({id:d.id,...d.data()})),exps=()=>collection(db,'requisitos_expedientes');
const PORTALES={estudiantes:'Estudiantes',coordinacion:'Coordinación',...areas};
let xlsx;const cargarXLSX=()=>xlsx??=new Promise((ok,no)=>{const s=h('script',{src:new URL('./vendor/xlsx.full.min.js',import.meta.url).href,onload:()=>ok(globalThis.XLSX),onerror:()=>{xlsx=null;no(Error('No se pudo cargar el lector de Excel.'))}});document.head.append(s)});
async function descargar(nombre,hoja){const X=await cargarXLSX(),w=X.utils.book_new(),s=X.utils.json_to_sheet(hoja);X.utils.book_append_sheet(w,s,'Datos');X.writeFile(w,nombre)}

function portales(){vista.replaceChildren(h('h2',{},'Portales'),h('p',{},'Comparte con cada área su enlace. Tú puedes entrar a los departamentales con tu mismo código.'),tabla(['Portal','Enlace'],Object.entries(PORTALES).map(([p,n])=>{const u=new URL('./'+p+'/',import.meta.url).href;return [n,h('a',{href:u},u)]})))}

let sincronizado=false;
// Cada vista pide solo lo que cambió (normalmente 1 lectura) y trabaja sobre la copia local.
async function alDia(){
  await copia.actualizar();if(sincronizado)return;sincronizado=true;await traer(false);
}
async function traer(forzar){
  try{const x=await sincronizar(cuenta,l,{forzar,avance:t=>decir(t)});l=x.listas;if(x.creados)await copia.actualizar();
    if(x.creados||forzar)decir((x.creados?x.creados+' estudiantes traídos de Firebase.':'No hay estudiantes nuevos en Firebase.')+(x.omitidos.length?' '+x.omitidos.length+' no se trajeron porque les falta nombre o carrera: '+x.omitidos.slice(0,10).join(', '):''),x.omitidos.length?'info':'ok');else decir();
  }catch(e){if(e.code!=='permission-denied')throw e;decir('Publica las reglas nuevas en Firebase para completar la actualización.','error')}
}
// El texto busca por cédula o por cualquier parte del nombre, en cualquier orden.
function filtrar({texto='',carrera='',periodo='',cumple}){
  const p=norm(texto).split(' ').filter(Boolean);
  return copia.lista.filter(r=>(!carrera||r.carrera===carrera)&&(!periodo||r.periodo===periodo)&&p.every(x=>r.busca.includes(x)||r.cedula.startsWith(x))&&(!cumple||cumple(r)));
}
function paginado(nodo,filas,pintar,tam=50){
  let n=0;const mas=boton('Ver más',()=>sigue());const sigue=()=>{n+=tam;nodo.replaceChildren(pintar(filas.slice(0,n)));mas.hidden=n>=filas.length;nodo.append(mas)};sigue();
}
const alEscribir=(t,fn)=>{let k;t.oninput=()=>{clearTimeout(k);k=setTimeout(fn,150)}};
const filtroLista={texto:'',carrera:'',periodo:''};
async function estudiantes(){
  await alDia();const f=filtroLista,t=h('input',{type:'search',value:f.texto,placeholder:'Cédula, nombre o apellido'}),ca=selector(l.carreras,f.carrera,'Todas'),pe=selector(l.periodos,f.periodo,'Todos'),sal=h('div'),n=h('p',{className:'tenue'});
  const ver=()=>{Object.assign(f,{texto:t.value,carrera:ca.value,periodo:pe.value});const r=filtrar(f);n.textContent=r.length+' de '+copia.lista.length+' estudiantes';paginado(sal,r,x=>tabla(['Cédula','Nombre','Carrera','Período','Avance',''],x.map(r=>[r.cedula,r.nombre,r.carrera,r.periodo,requisitos.filter(c=>completo(r,c)).length+' de '+requisitos.length,boton('Abrir',()=>ficha(r.id))])))};
  alEscribir(t,ver);ca.onchange=pe.onchange=ver;
  vista.replaceChildren(h('h2',{},'Estudiantes ('+copia.lista.length+')'),h('div',{className:'linea'},campo('Buscar',t),campo('Carrera',ca),campo('Período',pe)),n,sal,h('details',{},h('summary',{},'Opciones de datos'),boton('Traer nuevos de Firebase',async()=>{await traer(true);await estudiantes()}),boton('Volver a descargar todo',async()=>{if(!confirm('Gasta una lectura por estudiante. Úsalo solo si algo no coincide. ¿Continuar?'))return;const k=await copia.recargar();await estudiantes();decir(k+' expedientes descargados.','ok')})));ver();
}
// Registrar o corregir la modalidad queda en el historial.
function modalidadDe(r,listo){
  const s=selector(modalidades,r.modalidadTitulacion||'','Sin elegir');s.ariaLabel='Modalidad de titulación de '+r.nombre;
  return h('div',{className:'linea'},s,boton('Guardar modalidad',async()=>{
    const antes=r.modalidadTitulacion||'';if(s.value===antes)throw Error('No hay cambios que guardar.');if(antes&&!confirm('¿Cambiar «'+antes+'» por «'+(s.value||'Sin elegir')+'»?'))return;
    const b=writeBatch(db),hi=doc(collection(db,'requisitos_historial')),t=serverTimestamp();
    b.update(doc(db,'requisitos_expedientes',r.id),{modalidadTitulacion:s.value||deleteField(),inscripcion:s.value?{estado:'Confirmada',fecha:t,por:cuenta.usuario}:deleteField(),ultimo:{codigo:'MODALIDAD',rol:'admin',hist:hi.id},actualizado:t});
    b.set(hi,{expediente:r.id,codigo:'MODALIDAD',rol:'admin',anterior:antes||'Sin elegir',nuevo:s.value||'Sin elegir',observacion:'',usuario:cuenta.usuario,nombre:cuenta.nombre,fecha:t});
    await b.commit();await copia.actualizar();await listo();decir('Modalidad guardada.','ok');
  }));
}
async function ficha(id,volver=()=>estudiantes()){
  const r=await expediente(id);if(!r)throw Error('El expediente ya no existe.');const k=await getDocFromServer(doc(db,'requisitos_contactos',id)),c=k.exists()?k.data():{};
  const cambios=requisitos.flatMap(q=>(q.doble?['area','secretaria']:['secretaria']).map(rol=>{
    const act=estadoDe(r,q.codigo,rol),s=selector(estados,act),n=h('input',{placeholder:'Motivo u observación',maxLength:500});s.ariaLabel=q.nombre+' '+rol;if(act==='Rechazado')nota(id,q.codigo,rol).then(t=>{if(!n.value)n.value=t}).catch(()=>{});
    return [q.orden+'. '+q.nombre,rol==='area'?areas[q.area]:'Secretaría',etiqueta(rol==='secretaria'?textoSecretaria(r,q):act),h('div',{className:'linea'},s,n,boton('Guardar',async()=>{if(s.value===act&&!n.value.trim())throw Error('No hay cambios que guardar.');await cambiarEstado(cuenta,id,q.codigo,rol,s.value,n.value);await ficha(id,volver);decir('Guardado.','ok')}))]}));
  vista.replaceChildren(boton('← Volver',volver),h('h2',{},r.nombre),h('p',{},[r.cedula,r.carrera,r.periodo,r.sede,r.modalidad].join(' · ')),h('p',{className:'tenue'},(c.correo||'Sin correo')+' · '+(c.celular||'sin celular')),
    h('h3',{},'Modalidad de titulación'),modalidadDe(r,()=>ficha(id,volver)),
    h('h3',{},'Requisitos'),tabla(['Requisito','Valida','Estado','Cambiar'],cambios));
}

// Panel de control: cada estudiante con sus requisitos como indicadores pequeños.
const VER={todos:['Todos'],si:['Ya lo tienen',completo],no:['No lo tienen',(r,c)=>!completo(r,c)],
  area:['Falta que apruebe el área',(r,c)=>estadoDe(r,c.codigo,'area')!=='Aprobado'],sec:['Pendientes de revisión por Secretaría',porRevisar],mal:['Rechazados',(r,c)=>situacion(r,c)==='rechazado']};
const filtroControl={texto:'',carrera:'',periodo:'',req:'PPP',ver:'todos'};
function indicador(r,c){const k=situacion(r,c),[s,t]=situaciones[k];return h('span',{className:'ind '+k,title:c.nombre+': '+t,role:'img',ariaLabel:c.nombre+': '+t},h('b',{},c.codigo),h('i',{},s))}
async function control(){
  await alDia();
  const f=filtroControl,t=h('input',{type:'search',value:f.texto,placeholder:'Cédula, nombre o apellido'}),ca=selector(l.carreras,f.carrera,'Todas'),pe=selector(l.periodos,f.periodo,'Todos'),re=selector(requisitos.map(c=>[c.codigo,c.codigo+' · '+c.nombre]),f.req),ve=h('select'),resumen=h('div',{className:'resumen'}),lista=h('div'),n=h('p',{className:'tenue'});
  const fila=r=>h('div',{className:'fila'},h('div',{},h('button',{type:'button',className:'enlace',onclick:()=>ficha(r.id,control).catch(e=>decir(e.message,'error'))},r.nombre),h('small',{},[r.cedula,r.carrera,r.periodo].join(' · '))),h('div',{className:'inds'},requisitos.map(c=>{const i=indicador(r,c);if(c.codigo===f.req)i.classList.add('elegido');return i})),h('span',{className:'avance'},requisitos.filter(c=>completo(r,c)).length+'/'+requisitos.length));
  function ver(){
    const c=requisito(re.value),v=ve.value||f.ver;ve.replaceChildren(...Object.entries(VER).filter(([k])=>c.doble||!['area','sec'].includes(k)).map(([k,[x]])=>h('option',{value:k},x)));ve.value=[...ve.options].some(o=>o.value===v)?v:'todos';
    Object.assign(f,{texto:t.value,carrera:ca.value,periodo:pe.value,req:re.value,ver:ve.value});
    const base=filtrar(f),prueba=VER[f.ver][1],r=prueba?base.filter(x=>prueba(x,c)):base;
    resumen.replaceChildren(...requisitos.map(q=>{const p=base.filter(x=>porRevisar(x,q)).length,b=boton('',()=>{re.value=q.codigo;ver()});b.title=q.nombre;b.setAttribute('aria-pressed',q.codigo===f.req);if(p)b.classList.add('hay');b.append(h('b',{},q.codigo),h('span',{},base.filter(x=>completo(x,q)).length+' de '+base.length),h('small',{},p?p+' por revisar':q.doble?'':'Sin área'));return b}));
    n.textContent=c.nombre+' · '+VER[f.ver][0]+': '+r.length+' estudiantes';
    r.length?paginado(lista,r,x=>h('div',{},x.map(fila))):lista.replaceChildren(h('p',{className:'tenue'},'Ningún estudiante cumple ese filtro.'));
  }
  alEscribir(t,ver);ca.onchange=pe.onchange=re.onchange=ve.onchange=ver;
  vista.replaceChildren(h('h2',{},'Control de requisitos'),h('div',{className:'linea'},campo('Buscar',t),campo('Carrera',ca),campo('Período',pe),campo('Requisito',re),campo('Mostrar',ve)),resumen,h('div',{className:'leyenda'},Object.entries(situaciones).map(([k,[x,y]])=>h('span',{},h('span',{className:'ind '+k,'aria-hidden':'true'},h('i',{},x)),y))),n,lista);ver();
}

function carga(){
  const f=h('input',{type:'file',accept:'.xlsx,.xls,.csv'}),sal=h('div');
  vista.replaceChildren(h('h2',{},'Cargar estudiantes'),h('p',{},'Excel o CSV con las columnas cedula, nombre (o apellidos y nombres), carrera, periodo, sede y modalidad. Opcionales: correo y celular. El archivo no se guarda.'),campo('Archivo',f),boton('Revisar',async()=>{
    if(!f.files[0])throw Error('Elige un archivo.');const X=await cargarXLSX(),b=await f.files[0].arrayBuffer();let w;
    if(/\.csv$/i.test(f.files[0].name)){let t;try{t=new TextDecoder('utf-8',{fatal:true}).decode(b)}catch{t=new TextDecoder('windows-1252').decode(b)}w=X.read(t,{type:'string',raw:true})}else w=X.read(b);
    const copia=structuredClone(l),nuevas=[],x=leerFilas(X.utils.sheet_to_json(w.Sheets[w.SheetNames[0]],{header:1,raw:false,defval:''}),copia);
    for(const k of ['carreras','periodos','sedes','modalidades'])for(const v of copia[k])if(!l[k].includes(v))nuevas.push(v);
    sal.replaceChildren(h('h3',{},x.filas.length+' filas listas, '+x.errores.length+' con errores'),x.errores.length?h('div',{},h('p',{},'Estas filas no se cargarán. Corrígelas y vuelve a subir el mismo archivo; no se duplicará nadie.'),tabla(['Fila','Cédula','Problema'],x.errores.slice(0,100).map(e=>[e.fila,e.cedula,e.motivo]))):'',nuevas.length?h('p',{},'Valores nuevos que se agregarán a las listas: '+nuevas.join(', ')+'. Si alguno está mal escrito, corrígelo antes.'):'',x.filas.length?boton('Cargar '+x.filas.length+' estudiantes',async()=>{if(!confirm('¿Cargar '+x.filas.length+' estudiantes?'))return;const n=await importar(x.filas,copia);sal.replaceChildren(h('p',{},n.creados+' creados y '+n.actualizados+' actualizados.'),boton('Ver estudiantes',()=>ir('Estudiantes')));decir('Carga terminada.','ok')},'principal'):'',tabla(['Cédula','Nombre','Carrera','Período'],x.filas.slice(0,25).map(y=>[y.cedula,y.nombre,y.carrera,y.periodo])));
  },'principal'),sal);
}
// Repetible: los existentes solo actualizan datos personales, nunca requisitos ni inscripción.
async function importar(lista,nuevas){
  await copia.actualizar();const hay=new Set(copia.lista.map(r=>r.id));await guardarListas(nuevas);l=nuevas;let creados=0,actualizados=0;
  for(let i=0;i<lista.length;i+=30){
    const lote=await Promise.all(lista.slice(i,i+30).map(async x=>({...x,id:await idExpediente(x.cedula,x.carrera,x.periodo)})));
    const b=writeBatch(db),ahora=serverTimestamp();
    for(const {id,correo,celular,...x} of lote){indexar(b,x.cedula,id);
      const ref=doc(db,'requisitos_expedientes',id);
      if(hay.has(id)){b.update(ref,{nombre:x.nombre,busca:norm(x.nombre),sede:x.sede,modalidad:x.modalidad,actualizado:ahora});actualizados++}
      else{b.set(ref,{...x,busca:norm(x.nombre),requisitos:requisitosIniciales(),habilitado:false,origen:'excel',creado:ahora,actualizado:ahora,por:cuenta.usuario});creados++}
      if(correo||celular)b.set(doc(db,'requisitos_contactos',id),{...(correo&&{correo}),...(celular&&{celular}),actualizado:ahora,por:cuenta.usuario},{merge:true});
    }
    await b.commit();decir('Cargando '+Math.min(i+30,lista.length)+' de '+lista.length+'…');
  }
  return {creados,actualizados};
}

async function inscripciones(){
  await alDia();const t=h('input',{type:'search',placeholder:'Cédula, nombre o apellido'}),ca=selector(l.carreras,'','Todas'),pe=selector(l.periodos,'','Todos'),mo=selector([['no','Sin elegir'],...modalidades],'','Todas'),sal=h('div'),n=h('p',{className:'tenue'});
  const ver=()=>{const r=filtrar({texto:t.value,carrera:ca.value,periodo:pe.value,cumple:x=>!mo.value||(mo.value==='no'?!x.modalidadTitulacion:x.modalidadTitulacion===mo.value)});n.textContent=r.length+' estudiantes';paginado(sal,r,x=>tabla(['Cédula','Nombre','Carrera','Modalidad de titulación'],x.map(r=>[r.cedula,r.nombre,r.carrera,modalidadDe(r,ver)])),25)};
  alEscribir(t,ver);ca.onchange=pe.onchange=mo.onchange=ver;
  vista.replaceChildren(h('h2',{},'Inscripciones'),h('p',{className:'tenue'},'Registra aquí la modalidad que eligió cada estudiante. Él la verá al consultar con su cédula.'),h('div',{className:'linea'},campo('Buscar',t),campo('Carrera',ca),campo('Período',pe),campo('Modalidad',mo)),n,sal);ver();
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

async function estadisticas(){
  await alDia();const ca=selector(l.carreras,'','Todas'),pe=selector(l.periodos,'','Todos'),sal=h('div');
  const ver=()=>{const r=filtrar({carrera:ca.value,periodo:pe.value}),N=r.length,pc=x=>N?x+' ('+Math.round(100*x/N)+' %)':'0',cu=fn=>r.filter(fn).length;
    sal.replaceChildren(h('h3',{},N+' estudiantes'),tabla(['Modalidad de titulación','Estudiantes'],[...modalidades.map(m=>[m,pc(cu(x=>x.modalidadTitulacion===m))]),['Sin elegir',pc(cu(x=>!x.modalidadTitulacion))]]),h('h3',{},'Requisitos'),tabla(['Requisito','Completos','Por revisar en Secretaría','Faltan'],requisitos.map(q=>{const k=cu(x=>completo(x,q)),p=cu(x=>porRevisar(x,q));return [q.nombre,pc(k),q.doble?p:'—',N-k-p]})))};
  ca.onchange=pe.onchange=ver;vista.replaceChildren(h('h2',{},'Estadísticas'),h('div',{className:'linea'},campo('Carrera',ca),campo('Período',pe)),sal);ver();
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
  cuenta=c;vista.hidden=false;vista.replaceChildren(h('p',{className:'tenue'},'Abriendo tus datos… La primera vez en este equipo puede tardar un poco.'));l=await listas();await copia.abrir(c.id);
  ir=menu({nav,cuenta,salir,cargando:()=>vista.replaceChildren(h('p',{className:'tenue'},'Cargando…')),grupos:[
    ['Estudiantes',[['Estudiantes','estudiantes',estudiantes],['Cargar Excel','excel',carga],['Registro por QR','qr',()=>vistaCursos(vista,cuenta)],['Inscripciones','inscripciones',inscripciones]]],
    ['Seguimiento',[['Requisitos','control',control],['Estadísticas','estadisticas',estadisticas],['Historial','historial',historial]]],
    ['Administración',[['Usuarios','usuarios',usuarios],['Portales','portales',portales],['Configuración','configuracion',configuracion]]]
  ]});
  await ir('Estudiantes');
}});
