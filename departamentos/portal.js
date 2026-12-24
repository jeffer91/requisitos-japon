import {acceso} from '../core/cuentas.js';
import {requisitos,estados,estadoDe,areas,textoSecretaria,condicionPorRevisar} from '../core/catalogo.js';
import {expedientes,cambiarEstado,nota,listas} from '../core/datos.js';
import {db,collection,query,where,getCountFromServer} from '../core/firebase.js';
import {h,boton,campo,selector,etiqueta,decir} from '../core/ui.js';
const area=document.body.dataset.area,rol=area==='secretaria'?'secretaria':'area';
const catalogo=requisitos.filter(c=>area==='secretaria'||c.area===area&&c.doble);
const vista=document.getElementById('vista');let cuenta;
function bloque(r,c,alGuardar){
  const caja=h('div',{className:'req'}),actual=estadoDe(r,c.codigo,rol);
  const otra=rol==='area'?['Secretaría: ',etiqueta(textoSecretaria(r,c))]:['Área: ',etiqueta(estadoDe(r,c.codigo,'area'))];
  const s=selector(estados,actual),n=h('input',{placeholder:'Observación (obligatoria si rechazas)',maxLength:500,ariaLabel:'Observación de '+c.nombre});
  if(actual==='Rechazado')nota(r.id,c.codigo,rol).then(t=>{if(!n.value)n.value=t}).catch(()=>{});
  s.ariaLabel='Estado de '+c.nombre;
  caja.append(h('strong',{},c.nombre+' '),etiqueta(rol==='secretaria'?textoSecretaria(r,c):actual),c.doble?h('small',{},...otra):'',h('div',{className:'linea'},campo('Nuevo estado',s),campo('Observación',n),boton('Guardar',async()=>{
    if(s.value===estadoDe(r,c.codigo,rol)&&!n.value.trim())throw Error('No hay cambios que guardar.');
    const x=await cambiarEstado(cuenta,r.id,c.codigo,rol,s.value,n.value);Object.assign(r,x);alGuardar(c);
    decir('Guardado: '+c.nombre+' — '+s.value+(x.revalidar?'. Secretaría deberá validarlo de nuevo.':''),'ok');
  },'principal')));
  return caja;
}
function ficha(r,ver=catalogo){
  const a=h('article',{},h('h3',{},r.nombre||r.cedula),h('small',{},[r.cedula,r.carrera,r.periodo,r.sede].join(' · ')));
  // Solo se redibuja el requisito guardado (y la carpeta, que puede volver a Pendiente).
  const nodos={},pintar=c=>{const n=bloque(r,c,g=>{pintar(g);if(g.codigo!=='C'&&nodos.C)pintar(catalogo.find(x=>x.codigo==='C'))});if(nodos[c.codigo])nodos[c.codigo].replaceWith(n);else a.append(n);nodos[c.codigo]=n};
  ver.forEach(pintar);if(ver.length<catalogo.length)a.append(boton('Ver los '+catalogo.length+' requisitos',()=>a.replaceWith(ficha(r)),'enlace'));return a;
}
acceso({nodo:document.getElementById('login'),titulo:'Acceso de '+areas[area],aceptar:c=>c.rol==='admin'||c.rol==='area'&&c.area===area,async alEntrar(c,salir){
  cuenta=c;const l=await listas(),texto=h('input',{type:'search',placeholder:'Cédula o inicio de «Apellidos Nombres»'}),carrera=selector(l.carreras,'','Todas'),periodo=selector(l.periodos,'','Todos');
  const req=selector(catalogo.map(x=>[x.codigo,x.nombre]),catalogo[0].codigo),est=selector([['revisar',rol==='secretaria'?'Pendiente de revisión':'Aprobado, pendiente de Secretaría'],...estados],rol==='secretaria'?'revisar':'','Todos'),bandeja=h('div',{className:'resumen'}),lista=h('div'),mas=boton('Ver más',()=>buscar(true));let cursor=null;
  async function buscar(sigue=false){
    const f=texto.value.trim()?{texto:texto.value}:{carrera:carrera.value,periodo:periodo.value,condiciones:est.value==='revisar'?condicionPorRevisar(req.value):est.value?[['requisitos.'+req.value+'.'+rol,'==',est.value]]:[]};
    const x=await expedientes(f,sigue?cursor:null);cursor=x.cursor;if(!sigue)lista.replaceChildren();const solo=rol==='secretaria'&&est.value==='revisar'&&!texto.value.trim()?catalogo.filter(c=>c.codigo===req.value):catalogo;lista.append(...x.filas.map(r=>ficha(r,solo)));
    if(!lista.children.length)lista.append(h('p',{className:'tenue'},'No hay expedientes con ese filtro.'));mas.hidden=!cursor;
  }
  // Bandeja de Secretaría: cuántos esperan revisión en cada requisito.
  async function contar(){
    const ns=await Promise.all(catalogo.filter(x=>x.doble).map(async x=>[x,(await getCountFromServer(query(collection(db,'requisitos_expedientes'),...condicionPorRevisar(x.codigo).map(y=>where(...y))))).data().count]));
    bandeja.replaceChildren(...ns.map(([x,n])=>{const b=boton('',()=>{texto.value='';carrera.value=periodo.value='';req.value=x.codigo;est.value='revisar';return buscar()});b.title=x.nombre;b.append(h('b',{},x.codigo),h('span',{},n?n+' por revisar':'Al día'));if(n)b.classList.add('hay');return b}));
    return ns.find(([,n])=>n)?.[0];
  }
  mas.hidden=true;texto.onkeydown=e=>{if(e.key==='Enter')b.click()};const b=boton('Buscar',()=>buscar(),'principal');
  vista.hidden=false;vista.replaceChildren(h('div',{className:'linea'},h('h2',{style:'flex:1'},'Gestión de requisitos'),h('span',{className:'tenue'},c.nombre),boton('Salir',salir)),h('div',{className:'linea'},campo('Buscar estudiante',texto),campo('Carrera',carrera),campo('Período',periodo),catalogo.length>1?campo('Requisito',req):null,campo('Estado',est),b),h('small',{},'Si escribes en «Buscar estudiante», los demás filtros no se aplican.'),lista,mas);
  if(rol==='secretaria'){vista.querySelector('small').after(h('h3',{},'Pendientes de revisión'),bandeja,boton('Actualizar bandeja',contar));const primero=await contar();if(primero){req.value=primero.codigo;await buscar()}else lista.append(h('p',{className:'tenue'},'No hay requisitos esperando revisión.'))}
}});
