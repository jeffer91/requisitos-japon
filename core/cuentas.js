import {auth,db,doc,getDocFromServer,setDoc,serverTimestamp} from './firebase.js';
import {signInWithEmailAndPassword,createUserWithEmailAndPassword,signOut,deleteUser} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {derivar,sha256,usuarioLimpio} from './texto.js';
import {h,boton,campo,decir,mensaje} from './ui.js';
const leer=async id=>{const s=await getDocFromServer(doc(db,'requisitos_cuentas',id));return s.exists()?{id,...s.data()}:null};
async function entrar(usuario,codigo){
  if(!usuario.trim()||!codigo.trim())throw Error('Escribe tu usuario y tu código.');
  const k=await derivar(usuario,codigo),incorrecto=()=>Error('Usuario o código incorrecto.');let cuenta=await leer(k.id);
  if(!cuenta&&usuarioLimpio(usuario)!=='administrador')throw incorrecto();
  if(cuenta&&cuenta.activo!==true)throw Error('Este código ya no está activo. Pide uno nuevo.');
  try{await signInWithEmailAndPassword(auth,k.correo,k.contrasena)}
  catch(e){
    if(!['auth/invalid-credential','auth/user-not-found','auth/invalid-login-credentials'].includes(e.code))throw e;
    await createUserWithEmailAndPassword(auth,k.correo,k.contrasena); // primera entrada
  }
  if(!cuenta){
    cuenta={usuario:'administrador',nombre:'Administrador principal',rol:'admin',activo:true};
    // Primera entrada del administrador: solo las reglas saben cuál es su huella. Si no coincide, se deshace.
    try{await setDoc(doc(db,'requisitos_cuentas',k.id),{...cuenta,creado:serverTimestamp(),por:'administrador'})}
    catch(e){await deleteUser(auth.currentUser).catch(()=>signOut(auth));throw e.code==='permission-denied'?incorrecto():e}
    cuenta.id=k.id;
  }
  try{sessionStorage.setItem('rq-copia',k.llave)}catch{}
  return cuenta;
}
// Muestra el acceso y llama a alEntrar(cuenta) solo si aceptar(cuenta) es verdadero.
export async function acceso({nodo,titulo,ayuda,usuario='Usuario',aceptar,alEntrar}){
  const salir=async()=>{try{sessionStorage.removeItem('rq-copia')}catch{}await signOut(auth);location.reload()};
  const abrir=async c=>{if(!aceptar(c)){await signOut(auth);throw Error('Tu cuenta no corresponde a este portal.')}nodo.replaceChildren();nodo.hidden=true;await alEntrar(c,salir)};
  const formulario=()=>{
    nodo.hidden=false;
    const u=h('input',{autocomplete:'username',autocapitalize:'none',required:true}),c=h('input',{type:'password',autocomplete:'current-password',required:true});
    const ver=h('button',{type:'button',className:'enlace',onclick:()=>{c.type=c.type==='password'?'text':'password';ver.textContent=c.type==='password'?'Ver código':'Ocultar código'}},'Ver código');
    const b=h('button',{type:'submit',className:'principal'},'Entrar');
    const f=h('form',{},h('h2',{},titulo),ayuda&&h('p',{className:'tenue'},ayuda),campo(usuario,u),campo('Código',c),ver,b);
    f.onsubmit=async e=>{e.preventDefault();b.disabled=true;decir('Verificando…');try{const x=await entrar(u.value,c.value);decir();await abrir(x)}catch(err){decir(mensaje(err),'error')}finally{b.disabled=false}};
    nodo.replaceChildren(f);
  };
  await auth.authStateReady();
  if(auth.currentUser?.email){try{const c=await leer(await sha256(auth.currentUser.email));if(c?.activo&&aceptar(c)){await abrir(c);return}}catch(e){decir(mensaje(e),'error')}}
  formulario();
}
