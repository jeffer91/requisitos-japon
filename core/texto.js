// Funciones puras, sin Firebase: se prueban con Node.
export const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
// «TECNOLOGIA SUPERIOR EN MARKETING» se lee mejor como «Tecnologia Superior en Marketing».
export const legible=t=>limpio(t).toLowerCase().split(' ').map((x,i)=>i&&/^(de|del|la|las|los|el|en|y|e)$/.test(x)?x:x.charAt(0).toUpperCase()+x.slice(1)).join(' ');
export const limpio=s=>String(s??'').replace(/\s+/g,' ').trim();
// Excel suele borrar el cero inicial: 9 dígitos se completan a 10.
export function cedula(v){const d=String(v??'').replace(/[\s.-]/g,'');return /^\d{9}$/.test(d)?'0'+d:d}
export function cedulaValida(c){
  if(!/^\d{10}$/.test(c))return false;
  const p=+c.slice(0,2);if(!(p>=1&&p<=24||p===30)||+c[2]>6)return false;
  let s=0;for(let i=0;i<9;i++){let n=+c[i]*(i%2?1:2);if(n>9)n-=9;s+=n}
  return (10-s%10)%10===+c[9];
}
export const correoValido=c=>c.length<=254&&/^[^ @]+@[^ @]+[.][^ @]+$/.test(c);
export function celular(v){const d=String(v??'').replace(/[^\d+]/g,'');return /^9\d{8}$/.test(d)?'0'+d:d}
export const celularValido=c=>/^[+]?[0-9]{9,15}$/.test(c);
export const canon=(lista,v)=>lista.find(x=>norm(x)===norm(v))||limpio(v);
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
export const sha256=async t=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t)));
// Un estudiante tiene un solo expediente por carrera y período, sin importar tildes ni mayúsculas.
export const idExpediente=async(ced,carrera,periodo)=>ced+'-'+(await sha256(norm(carrera)+'|'+norm(periodo))).slice(0,10);
const LETRAS='ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function nuevoCodigo(n=8){let r='';while(r.length<n){const b=crypto.getRandomValues(new Uint8Array(1))[0];if(b<LETRAS.length*8)r+=LETRAS[b%LETRAS.length]}return r.match(/.{4}/g).join('-')}
export const usuarioLimpio=u=>norm(u).replace(/[^a-z0-9._-]/g,'');
// Del usuario y el código salen un correo interno, una contraseña y el id de la cuenta. El código nunca se guarda.
export async function derivar(usuario,codigo){
  const e=new TextEncoder(),clave=await crypto.subtle.importKey('raw',e.encode(String(codigo).toUpperCase().replace(/[^A-Z0-9]/g,'')),'PBKDF2',false,['deriveBits']);
  const h=hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',iterations:150000,salt:e.encode('requisitos-japon|'+usuarioLimpio(usuario))},clave,512));
  const correo=h.slice(0,40)+'@japon-49890.firebaseapp.com';
  return {correo,contrasena:h.slice(40,88),llave:h.slice(88,120),id:await sha256(correo)};
}
const ALIAS={cedula:['cedula','identificacion','numero de cedula','ci','documento'],nombre:['nombre','nombre completo','estudiante','apellidos y nombres','nombres y apellidos'],nombres:['nombres'],apellidos:['apellidos'],carrera:['carrera'],periodo:['periodo','periodo academico'],sede:['sede','campus'],modalidad:['modalidad','modalidad de estudios'],correo:['correo','email','correo electronico','correo institucional','correo personal'],celular:['celular','telefono','whatsapp']};
// Lista para un plan. Tolera filas con columnas corridas: carrera, sede y correo se buscan por su contenido.
const COMUNES=new Set(['tecnologia','tecnologico','tecnico','superior','tecnica','carrera']);
const palabras=t=>norm(t).split(/[^a-z0-9]+/).filter(x=>x.length>4&&!COMUNES.has(x));
const DEBILES=new Set(['educacion','administracion','gestion','desarrollo','integral','humano']); // compartidas por varias carreras
// Acepta un error de tipeo, pero no une carreras distintas que solo comparten una palabra general.
export function parecida(v,lista){
  const p=palabras(v);if(!p.length||String(v).includes('@'))return '';
  const e=lista.find(x=>norm(x)===norm(v));if(e)return e;
  const n=lista.map(x=>{const q=palabras(x),c=p.filter(y=>q.includes(y));return [x,c.length===p.length||c.some(y=>!DEBILES.has(y))&&c.length>=p.length/2?c.length*10-q.length:0]}).filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]);
  return n.length&&(n.length===1||n[0][1]>n[1][1])?n[0][0]:'';
}
const sedeDe=(t,sedes)=>sedes.find(y=>norm(y)===norm(t))||(/matriz|pomasqui/.test(norm(t))&&(sedes.find(y=>/matriz|pomasqui/.test(norm(y)))||sedes.find(y=>norm(y)==='quito')))||parecida(t,sedes);
export function leerLista(matriz,{carreras=[],sedes=[]}={}){
  const ini=matriz.findIndex(f=>f.some(c=>ALIAS.cedula.includes(norm(c))));if(ini<0)throw Error('No encontré una columna llamada "cedula".');
  const col={};matriz[ini].forEach((t,i)=>{for(const k in ALIAS)if(!(k in col)&&ALIAS[k].includes(norm(t)))col[k]=i});
  const filas=[],invalidas=[],repetidas=[],vistas=new Set();
  matriz.slice(ini+1).forEach((f,i)=>{
    const v=k=>k in col?limpio(f[col[k]]):'',fila=ini+i+2,ced=cedula(v('cedula'));if(!ced&&!v('apellidos')&&!v('nombre'))return;
    if(!cedulaValida(ced)){invalidas.push({fila,cedula:ced||'vacía'});return}
    if(vistas.has(ced)){repetidas.push({fila,cedula:ced});return}vistas.add(ced);
    const cerca='carrera' in col?f.slice(col.carrera,col.carrera+3):[],correos=f.map(x=>limpio(x).toLowerCase()).filter(correoValido),tel=celular(v('celular'));
    let carrera='',visto='';for(const x of cerca)if(!carrera){carrera=parecida(x,carreras);if(carrera)visto=limpio(x)}
    const lugar='sede' in col?f.slice(Math.max(0,col.sede-1),col.sede+1).map(limpio).filter(Boolean):[]; // solo cerca de su columna: otras hablan de dónde está la carpeta
    filas.push({fila,cedula:ced,nombre:(v('nombre')||limpio(v('apellidos')+' '+v('nombres'))).toUpperCase().slice(0,120),carrera,textoCarrera:visto||limpio(cerca.find(x=>limpio(x)&&!String(x).includes('@')&&!/examen|articulo|proyecto|trabajo/.test(norm(x)))||''),sede:lugar.map(x=>sedeDe(x,sedes)).find(Boolean)||'',correo:correos[0]||'',celular:celularValido(tel)?tel:''});
  });
  return {filas,invalidas,repetidas};
}
// Solo la columna de cédulas de una hoja, sin repetidas.
export function leerCedulas(matriz){
  const ini=matriz.findIndex(f=>f.some(c=>ALIAS.cedula.includes(norm(c))));if(ini<0)throw Error('No encontré una columna llamada "cedula".');
  const i=matriz[ini].findIndex(c=>ALIAS.cedula.includes(norm(c)));return [...new Set(matriz.slice(ini+1).map(f=>cedula(limpio(f[i]))).filter(Boolean))];
}
// Recibe la matriz de una hoja. Devuelve filas listas y errores por fila; nunca lanza por una fila mala.
export function leerFilas(matriz,listas,carreraDe=canon){
  const filas=[],errores=[],vistos=new Map();
  const ini=matriz.findIndex(f=>f.some(c=>ALIAS.cedula.includes(norm(c))));
  if(ini<0)throw Error('No encontré una columna llamada "cedula".');
  const col={};matriz[ini].forEach((t,i)=>{for(const k in ALIAS)if(!(k in col)&&ALIAS[k].includes(norm(t)))col[k]=i});
  const faltan=['carrera','periodo','sede','modalidad'].filter(k=>!(k in col));
  if(!('nombre' in col)&&!('nombres' in col))faltan.unshift('nombre');
  if(faltan.length)throw Error('Faltan columnas: '+faltan.join(', ')+'.');
  matriz.slice(ini+1).forEach((f,i)=>{
    const n=ini+i+2,v=k=>k in col?limpio(f[col[k]]):'';
    if(!f.some(c=>limpio(c)))return;
    const x={cedula:cedula(v('cedula')),nombre:v('nombre')||limpio(v('apellidos')+' '+v('nombres')),correo:v('correo').toLowerCase(),celular:celular(v('celular'))};
    for(const [k,l] of [['carrera','carreras'],['periodo','periodos'],['sede','sedes'],['modalidad','modalidades']])x[k]=(k==='carrera'?carreraDe:canon)(listas[l]||[],v(k));
    const e=[];
    if(!cedulaValida(x.cedula))e.push('cédula inválida ('+(v('cedula')||'vacía')+')');
    for(const [k,m] of [['nombre',120],['carrera',160],['periodo',80],['sede',80],['modalidad',80]]){if(!x[k])e.push('falta '+k);else if(x[k].length>m)e.push(k+' demasiado largo')}
    if(x.correo&&!correoValido(x.correo))e.push('correo inválido');
    if(x.celular&&!celularValido(x.celular))e.push('celular inválido');
    const llave=[x.cedula,norm(x.carrera),norm(x.periodo)].join('|');
    if(!e.length&&vistos.has(llave))e.push('repetida con la fila '+vistos.get(llave));
    if(e.length)errores.push({fila:n,cedula:x.cedula,motivo:e.join('; ')});
    else{vistos.set(llave,n);for(const [k,l] of [['carrera','carreras'],['periodo','periodos'],['sede','sedes'],['modalidad','modalidades']])if(!(listas[l]??=[]).includes(x[k]))listas[l].push(x[k]);filas.push(x)}
  });
  return {filas,errores};
}
