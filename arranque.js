// Abre cada portal siempre con la versión publicada, aunque el navegador tenga archivos viejos guardados.
(async()=>{
  const yo=document.currentScript,raiz=new URL('.',yo.src),principal=new URL(yo.dataset.main,document.baseURI).href;
  const leer=async()=>(await fetch(new URL('version.json?t='+Date.now(),raiz),{cache:'no-store',signal:AbortSignal.timeout?.(5000)})).json();
  let actual;
  try{
    actual=await leer();let previa=null;try{previa=localStorage.getItem('rq-version')}catch{}
    if(actual.v!==previa){
      await Promise.all(actual.archivos.map(a=>fetch(new URL(a,raiz),{cache:'reload'})));
      document.querySelector('link[rel=stylesheet]').href=new URL('estilos.css?v='+actual.v,raiz);
      try{localStorage.setItem('rq-version',actual.v)}catch{}
    }
  }catch{} // sin conexión: se abre con lo que haya
  import(principal);
  let avisado=false;
  const revisar=async()=>{if(avisado||document.hidden||!actual)return;try{const x=await leer();if(x.v===actual.v)return;avisado=true;const b=document.createElement('button');b.type='button';b.id='version';b.textContent='Hay una versión nueva. Toca aquí para actualizar.';b.onclick=()=>location.reload();document.body.append(b)}catch{}};
  setInterval(revisar,300000);document.addEventListener('visibilitychange',revisar);
})();
