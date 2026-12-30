import test from 'node:test';
import assert from 'node:assert/strict';
import {buscarFichas,ordenarHistorial,rolesNotas} from '../core/ficha.js';
import {requisitos} from '../core/catalogo.js';
const base=[
  {id:'a',nombre:'LÓPEZ PÉREZ ANA MARÍA',cedula:'0912345675',carrera:'Carrera A',periodo:'1'},
  {id:'b',nombre:'LÓPEZ PÉREZ ANA MARÍA',cedula:'0912345675',carrera:'Carrera B',periodo:'2'},
  {id:'c',nombre:'PÉREZ JUAN',cedula:'1712345675'}
];
test('busca nombres, apellidos, tildes, orden libre y cédulas sin mezclar expedientes',()=>{
  for(const texto of ['ana lopez','MARÍA PÉREZ','0912345675','912345675','09-12345675','0912'])assert.deepEqual(buscarFichas(base,texto).map(x=>x.id),['a','b']);
  assert.deepEqual(buscarFichas(base,'Juan').map(x=>x.id),['c']);
  for(const texto of ['','   ','nadie','0000000000','...'])assert.deepEqual(buscarFichas(base,texto),[]);
});
test('historial individual y por lote usa solo el estado anterior del expediente elegido',()=>{
  const t=n=>({toMillis:()=>n});
  const uno={id:'1',expediente:'a',anterior:'Pendiente',fecha:t(1)};
  const lote={id:'2',expedientes:['a','b'],antes:{a:'Rechazado',b:'Aprobado'},fecha:t(2)};
  const otro={id:'3',expediente:'b',fecha:t(3)};
  const r=ordenarHistorial([[uno,lote],[lote,otro]],'a');
  assert.deepEqual(r.map(x=>[x.id,x.anterior]),[['2','Rechazado'],['1','Pendiente']]);
});
test('consulta las notas de todos los roles de los requisitos vigentes',()=>{
  assert.equal(rolesNotas.length,requisitos.reduce((s,q)=>s+(q.doble?2:1),0));
  assert.ok(rolesNotas.every(({q,rol})=>rol==='secretaria'||q.doble));
  assert.equal(new Set(rolesNotas.map(({q,rol})=>q.codigo+'_'+rol)).size,rolesNotas.length);
});
