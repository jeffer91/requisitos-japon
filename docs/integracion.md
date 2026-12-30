# Integración
## Puesta en marcha
1. Firebase → Authentication → habilitar Correo electrónico/contraseña.
2. Firebase → Firestore → Reglas: publicar `firestore.rules` completo, **sustituyendo antes `id == 'PENDIENTE'` por la huella de la cuenta principal**, que no se guarda aquí porque el repositorio es público. Incluye también las reglas de EstuTit, la encuesta y los respaldos: no publicar el archivo del repositorio `estutitJapon`, está desactualizado y las borraría.
3. Entrar en `/` con usuario `administrador` y el código principal. Crear un administrador personal en Usuarios.
4. Crear los usuarios del personal. Los estudiantes no necesitan cuenta.

## Cuentas
Del usuario y el código se derivan (PBKDF2) un correo interno y una contraseña. El id de `requisitos_cuentas` es la huella de ese correo. No se guarda ningún código. Renovar un código crea otra cuenta y desactiva la anterior. La huella de la cuenta principal solo está en las reglas publicadas en Firebase; para cambiar su código hay que publicar otra huella y desactivar la cuenta anterior.

## Colecciones
- `requisitos_expedientes/{cedula-huella}`: uno por estudiante, carrera y período.
- `requisitos_notas`: motivos, separados para que un área no lea los de otra.
- `requisitos_contactos`: correo y celular; solo administración.
- `requisitos_historial`: inmutable; las reglas exigen una entrada por cada cambio de estado.
- `requisitos_cuentas`, `requisitos_cursos`, `requisitos_registros`, `requisitos_config/listas`.

## Origen de los estudiantes
Al abrir «Estudiantes», `sincronia.js` compara cuántos perfiles hay en `estutit_encuesta_perfiles` con la última vez y crea los expedientes que faltan. No modifica esa colección ni a quien ya tiene expediente.

## Estudiantes
Consultan solo con la cédula, sin cuenta y en modo lectura: `requisitos_cedulas/{cedula}` lleva al expediente. Quien conozca una cédula puede ver nombre, carrera, avance y modalidad. No se publican motivos de rechazo ni contactos. La modalidad la registra el administrador.

## Consumo
`core/copia.js` guarda en el equipo del administrador una copia cifrada (AES-GCM, con llave derivada de su código) y pide solo expedientes con `actualizado` posterior. Todo cambio de un expediente debe escribir `actualizado`. Los borrados hechos en la consola no se detectan: usar «Volver a descargar todo».

## Planes de titulación
`requisitos_config/planes` guarda `{lista:[{nombre,activo}]}`. Cada expediente lleva en `proceso` el nombre de su plan. Las áreas ven juntos los planes activos. Al cargar un Excel solo se toma la lista (`leerLista` tolera columnas corridas); nunca estados ni pagos. El registro por QR agrega al primer plan activo.

## Consumo por aprobación
`cambiarLote` guarda hasta 400 estudiantes con un único `requisitos_historial` (`expedientes`, `antes`): una escritura por estudiante más una por grupo. `tocado.<área>` permite que cada portal descargue solo lo que le afecta.

`BC` se muestra como **VC**. `DEP` (Deportes) se agregó después: los expedientes anteriores no lo tienen y se entiende como «Sin verificar».

## Versiones
`arranque.js` compara `version.json` con la última versión vista y vuelve a bajar los archivos si cambió. Tras editar un `.js` o `.css`, ejecutar `npm run version`; la prueba falla si se olvida.

## Límites conocidos
- Firebase admite 100 altas de cuenta por hora desde una misma red (solo afecta a la primera entrada del personal).
- Solo se aceptan cédulas ecuatorianas válidas; no pasaportes.
- El personal ve nombre, cédula y estados de todos los expedientes; no contactos ni motivos de otras áreas.

## Ficha del estudiante (administración)
Consulta de solo lectura desde el menú de Administración. Busca toda la base mediante autocompletado al escribir desde dos caracteres; usa la copia cifrada existente, revalida el acceso antes de mostrar coincidencias y actualiza la copia como máximo una vez por minuto durante las búsquedas. Permite seleccionar con el ratón o las flechas y Enter, y distingue expedientes por carrera y período. Al elegir uno, consulta en servidor el expediente, contactos, notas de los requisitos, historial individual y por lote, y registros QR de esa carrera y período. Verifica que la cuenta siga activa y sea administradora antes de mostrar datos. No crea nuevas colecciones ni guarda contactos, observaciones o historial en la copia local.

Búsqueda por celular: normaliza espacios, guiones, prefijo +593 y cero inicial. Dado que las reglas actuales permiten solamente la lectura individual de contactos por administradores, una búsqueda numérica completa puede consultar esos documentos en lotes; conserva solo los celulares temporalmente en memoria de la ficha (5 minutos), sin crear otra colección ni guardar nuevos datos locales.
