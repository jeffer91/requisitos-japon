import test from 'node:test';import assert from 'node:assert/strict';
import {cedula,cedulaValida,leerFilas,idExpediente,derivar,nuevoCodigo} from '../core/texto.js';
test('cédulas',()=>{assert.equal(cedula('912345675'),'0912345675');assert.ok(cedulaValida('0912345675'));for(const c of ['9999999999','1234567890','091234567'])assert.ok(!cedulaValida(c))});
test('un expediente por carrera y período, sin importar tildes',async()=>assert.equal(await idExpediente('0912345675','Enfermería','2026-2'),await idExpediente('0912345675',' ENFERMERIA ','2026-2')));
test('filas malas no detienen la carga',()=>{const x=leerFilas([['Cédula','Nombre','Carrera','Período','Sede','Modalidad'],['912345675','A B','Enfermería','2026-2','Quito','En línea'],['0912345675','A B','enfermeria','2026-2','Quito','En línea'],['1','','','','','']],{});assert.equal(x.filas.length,1);assert.equal(x.errores.length,2)});
test('el código no distingue guiones ni mayúsculas',async()=>{const c=nuevoCodigo();assert.deepEqual(await derivar('Ana',c),await derivar('ana',c.replace('-','').toLowerCase()));assert.notEqual((await derivar('ana',c)).id,(await derivar('luis',c)).id)});
