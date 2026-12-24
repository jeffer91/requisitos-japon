import {cotejar,claveCarrera,proponer} from '../core/carreras.js';
import test from 'node:test';import assert from 'node:assert/strict';
import {cedula,cedulaValida,leerFilas,idExpediente,derivar,nuevoCodigo,leerLista} from '../core/texto.js';
test('cédulas',()=>{assert.equal(cedula('912345675'),'0912345675');assert.ok(cedulaValida('0912345675'));for(const c of ['9999999999','1234567890','091234567'])assert.ok(!cedulaValida(c))});
test('un expediente por carrera y período, sin importar tildes',async()=>assert.equal(await idExpediente('0912345675','Enfermería','2026-2'),await idExpediente('0912345675',' ENFERMERIA ','2026-2')));
test('filas malas no detienen la carga',()=>{const x=leerFilas([['Cédula','Nombre','Carrera','Período','Sede','Modalidad'],['912345675','A B','Enfermería','2026-2','Quito','En línea'],['0912345675','A B','enfermeria','2026-2','Quito','En línea'],['1','','','','','']],{});assert.equal(x.filas.length,1);assert.equal(x.errores.length,2)});
test('el código no distingue guiones ni mayúsculas',async()=>{const c=nuevoCodigo();assert.deepEqual(await derivar('Ana',c),await derivar('ana',c.replace('-','').toLowerCase()));assert.notEqual((await derivar('ana',c)).id,(await derivar('luis',c)).id)});
test('lista con columnas corridas',()=>{
  const x=leerLista([['N.º','Apellidos ','Nombres','Cédula','Correo','Carrera','mecanismo','ASISTIO','Sede','Ubicación carpeta'],
    ['1','PÉREZ ','ANA','912345675','a@b.co','Mecánica Automotriz','TECNICA','','Matriz-Pomasqui','QUITO'],
    ['2','LUNA','LUIS','1712345675','l@b.co','l@itsjapon.edu.ec','Gastronomía','Matriz-Pomasqui','2024-2','QUITO'],
    ['3','PEREZ','ANA','0912345675','','','','','',''],['4','X','Y','1712345678','','','','','','']],{carreras:['TECNOLOGIA SUPERIOR EN MECANICA AUTOMOTRIZ','GASTRONOMIA'],sedes:['QUITO','MATRIZ POMASQUI']});
  assert.deepEqual(x.filas.map(f=>[f.cedula,f.carrera,f.sede]),[['0912345675','TECNOLOGIA SUPERIOR EN MECANICA AUTOMOTRIZ','MATRIZ POMASQUI'],['1712345675','GASTRONOMIA','MATRIZ POMASQUI']]);
  assert.equal(x.repetidas.length,1);assert.equal(x.invalidas.length,1)});
test('carreras oficiales',()=>{
  for(const [a,b] of [['TECNOLOGIA SUPERIOR EN DESARROLLO DE SOFTWARE','Desarrollo de Software'],['TECNOLOGÍA SUPERIOR EN ADMINISTRACIÓN','Administración'],['MARKETING','Marketing'],['REHABILITACION FISICA','Rehabilitación Física'],['Tecnicatura Superior en Enfermería','Enfermería'],['Tecnología Superior Universitaria en Estética Integral','Estética Integral']])assert.deepEqual(cotejar(a),{oficial:b,seguro:true},a);
  for(const a of ['Parvularia','Educación Inclusiva','Administración de empresas','MARKETING EN LINEA','Turismo'])assert.equal(cotejar(a).seguro,false,a);
  assert.equal(claveCarrera('TECNOLOGIA SUPERIOR EN MARKETING'),claveCarrera('Marketing'))});
test('no asigna sola una carrera dudosa',()=>{const l=['Administración','Administración de Empresas e Inteligencia de Negocios','Educación Inicial','Marketing'];assert.equal(proponer(l,'Administración de empresas',l[1]),'');assert.equal(proponer(l,'Parvularia',''),'');assert.equal(proponer(l,'TECNOLOGIA SUPERIOR EN MARKETING'),'Marketing');assert.equal(proponer([...l,'PARVULARIA'],'Parvularia'),'PARVULARIA')});
