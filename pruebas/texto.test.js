import {cotejar,claveCarrera,opcionesCarrera} from '../core/carreras.js';
import test from 'node:test';import assert from 'node:assert/strict';
import {cedula,cedulaValida,leerFilas,idExpediente,derivar,nuevoCodigo,leerLista,parecida} from '../core/texto.js';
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
  for(const [a,b] of [['TECNOLOGIA SUPERIOR EN DESARROLLO DE SOFTWARE','Desarrollo de Software'],['TECNOLOGÍA SUPERIOR EN ADMINISTRACIÓN','Administración'],['MARKETING','Marketing'],['Tecnicatura Superior en Enfermería','Enfermería'],['Tecnología Superior Universitaria en Estética Integral','Estética Integral'],['ASISTENCIA EN EDUCACION INCLUSIVA CON NIVEL EQUIVALENTE A TECNOLOGIA SUPERIOR','Asistencia en Educación Inclusiva'],['EDUCACION INICIAL','Educación Inicial'],['TECNOLOGIA SUPERIOR EN MECÁNICA AUTOMOTRIZ','Mecánica Automotriz'],['PARVULARIA','Parvularia'],['ADMINISTRACIÓN DE EMPRESAS','Administración de Empresas']]){const c=cotejar(a);assert.deepEqual([c.oficial,c.seguro],[b,true],a)}
  assert.deepEqual(cotejar('Educación Inclusiva'),{oficial:'Asistencia en Educación Inclusiva',seguro:false});assert.deepEqual(cotejar('Rehabilitación físicac'),{oficial:'Rehabilitación Física',seguro:false});
  assert.equal(cotejar('MARKETING EN LINEA').seguro,false);assert.equal(cotejar('Educación especial').oficial,'');
  assert.equal(parecida('EDUCACION INICIAL',['ASISTENCIA EN EDUCACION INCLUSIVA','MARKETING']),'');
  assert.ok(!opcionesCarrera(['MARKETING','Otra rara']).includes('MARKETING')&&opcionesCarrera(['Otra rara']).includes('Otra rara'));
  assert.equal(claveCarrera('TECNOLOGIA SUPERIOR EN MARKETING'),claveCarrera('Marketing'))});
