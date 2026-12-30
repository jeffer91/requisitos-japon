import test from 'node:test';
import assert from 'node:assert/strict';
import {buscarFichas,buscarCelulares,unirCoincidencias,telefonoComparable,ordenarHistorial,rolesNotas} from '../core/ficha.js';
import {requisitos} from '../core/catalogo.js';
const base=[
  {id:'a',nombre:'LÓPEZ PÉREZ ANA MARÍA',cedula:'0912345675',carrera:'Carrera A',periodo:'1'},
  {id:'b',nombre:'LÓPEZ PÉREZ ANA MARÍA',cedula:'0912345675',carrera:'Carrera B',periodo:'2'},
  {id:'c',nombre:'PÉREZ JUAN',cedula:'1712345675'}
];
test('busca nombres, apellidos, tildes, orden libre y cédulas sin mezclar expedientes',()=>{
  for(const texto of ['ana lopez','MARÍA PÉREZ','0912345675','912345675','09-12345675','0912','091234567'])assert.deepEqual(buscarFichas(base,texto).map(x=>x.id),['a','b']);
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

test('buscador predictivo: muestra opciones al escribir, no abre hasta seleccionar y descarta búsquedas antiguas',async()=>{
  // DOM mínimo para probar eventos sin iniciar Firebase ni usar datos reales.
  const {vistaFicha}=await import('../core/ficha.js');
  class Elemento{
    constructor(tag){this.tagName=tag;this.children=[];this.attrs={};this.hidden=false;this.value='';this.isConnected=true;this.id='';this.oninput=null;this.onkeydown=null;this.onclick=null;this.onmousedown=null;this.onsubmit=null;this.onfocusout=null}
    setAttribute(k,v){this.attrs[k]=String(v);if(k==='id')this.id=String(v)}
    removeAttribute(k){delete this.attrs[k]}
    append(...xs){this.children.push(...xs)}
    replaceChildren(...xs){this.children=xs}
    set textContent(v){this.children=[String(v)]}
    get textContent(){return this.children.map(x=>typeof x==='object'?x.textContent:String(x)).join('')}
    contains(x){return x===this||this.children.some(c=>c instanceof Elemento&&c.contains(x))}
    focus(){}
    scrollIntoView(){}
  }
  const anterior=globalThis.document;
  globalThis.document={createElement:tag=>new Elemento(tag)};
  const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const encontrar=(n,p)=>p(n)?n:n.children?.filter(x=>x instanceof Elemento).map(x=>encontrar(x,p)).find(Boolean);
  const nodo=new Elemento('section');
  let leidos=[],refrescos=0;
  const api={autorizar:async()=>{},actualizar:async()=>{refrescos++},lista:()=>base,
    leerExpediente:async id=>{leidos.push(id);return null},
    leerContacto:async()=>null,leerNota:async()=>null,leerHistorial:async()=>[],leerRegistros:async()=>[]};
  try{
    vistaFicha(nodo,api);
    const t=encontrar(nodo,x=>x.tagName==='input'),lista=encontrar(nodo,x=>x.id==='ficha-opciones'),form=encontrar(nodo,x=>x.tagName==='form');
    t.value='ana';t.oninput();await delay(320);
    assert.equal(lista.children.length,2);
    assert.deepEqual(leidos,[]);
    assert.equal(t.attrs['aria-expanded'],'true');
    assert.ok(lista.children[0].textContent.includes('Carrera A'));
    assert.ok(lista.children[1].textContent.includes('Carrera B'));
    t.onkeydown({key:'ArrowDown',preventDefault(){}});
    t.onkeydown({key:'ArrowDown',preventDefault(){}});
    assert.equal(t.attrs['aria-activedescendant'],'ficha-opcion-1');
    form.onsubmit({preventDefault(){}});await delay(0);
    assert.deepEqual(leidos,['b']);
    assert.equal(t.attrs['aria-expanded'],'false');
    t.value='juan';t.oninput();t.value='ana';t.oninput();await delay(320);
    assert.equal(lista.children.length,2);
    assert.equal(refrescos,1);
    t.onkeydown({key:'Escape',preventDefault(){}});
    assert.equal(lista.children.length,0);
    t.value='juan';t.oninput();await delay(320);
    assert.equal(lista.children.length,1);
    assert.deepEqual(leidos,['b']);
    lista.children[0].onclick();await delay(0);
    assert.deepEqual(leidos,['b','c']);
  }finally{globalThis.document=anterior}
});

test('celular con espacios, guiones, cero y código de Ecuador sin perder expedientes',()=>{
  const contactos=new Map([['a','0990000000'],['b','+593990000000'],['c','0987654321']]);
  for(const texto of ['99 000 0000','099-000-0000','+593 99 000 0000','593990000000','09900']){
    assert.deepEqual(buscarCelulares(base,texto,contactos).map(x=>x.id),['a','b']);
  }
  assert.equal(telefonoComparable('099 000 0000'),'990000000');
  assert.deepEqual(unirCoincidencias([base[0]],buscarCelulares(base,'99 000 0000',contactos)).map(x=>x.id),['a','b']);
  assert.deepEqual(buscarCelulares(base,'ANA',contactos),[]);
});
