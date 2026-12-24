# Integración
## Puesta en marcha
1. Firebase → Authentication → habilitar Correo electrónico/contraseña.
2. Firebase → Firestore → Reglas: publicar `firestore.rules` completo, **sustituyendo antes `id == 'PENDIENTE'` por la huella de la cuenta principal**, que no se guarda aquí porque el repositorio es público. Incluye también las reglas de EstuTit, la encuesta y los respaldos: no publicar el archivo del repositorio `estutitJapon`, está desactualizado y las borraría.
3. Entrar en `/` con usuario `administrador` y el código principal. Crear un administrador personal en Usuarios.
4. Cargar el Excel, crear usuarios y generar códigos.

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

## Límites conocidos
- Firebase admite 100 altas de cuenta por hora desde una misma red (primera entrada de cada persona).
- Solo se aceptan cédulas ecuatorianas válidas; no pasaportes.
- El personal ve nombre, cédula y estados de todos los expedientes; no contactos ni motivos de otras áreas.
