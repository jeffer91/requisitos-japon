import {acceso} from '../core/cuentas.js';
import {menu} from '../core/menu.js';
import {vistaCursos} from './modulo.js';
import {expedientes,renovarCodigo} from '../core/datos.js';
import {requisitos,completo} from '../core/catalogo.js';
import {h,boton,campo,tabla,mostrarCodigo,selector} from '../core/ui.js';
const nav=document.getElementById('nav'),vista=document.getElementById('vista');
function vistaEstudiantes(cuenta){
  const t=h('input',{type:'search',placeholder:'Cédula o apellidos'}),carrera=selector(cuenta.carreras,cuenta.carreras[0]),sal=h('div');
  const pintar=async()=>{const x=await expedientes({texto:t.value,carrera:carrera.value});const f=x.filas.filter(r=>cuenta.carreras.includes(r.carrera));sal.replaceChildren(tabla(['Cédula','Nombre','Período','Avance',''],f.map(r=>[r.cedula,r.nombre,r.periodo,requisitos.filter(c=>completo(r,c)).length+' de 12',boton('Nuevo código',async()=>{if(!confirm('El código anterior de '+r.nombre+' dejará de funcionar. ¿Continuar?'))return;mostrarCodigo(r.nombre,r.cedula,await renovarCodigo(cuenta,r))})])),x.cursor?h('small',{},'Se muestran los primeros 25. Escribe el apellido o la cédula para encontrar a los demás.'):'')};
  vista.replaceChildren(h('h2',{},'Estudiantes'),h('div',{className:'linea'},campo('Buscar',t),campo('Carrera',carrera),boton('Buscar',pintar,'principal')),sal);
}
acceso({nodo:document.getElementById('login'),titulo:'Acceso de coordinación',aceptar:c=>c.rol==='coordinador',async alEntrar(c,salir){
  vista.hidden=false;
  await menu({nav,cuenta:c,salir,grupos:[['Coordinación',[['Registro por QR','qr',()=>vistaCursos(vista,c)],['Estudiantes','estudiantes',()=>vistaEstudiantes(c)]]]]})('Registro por QR');
}});
