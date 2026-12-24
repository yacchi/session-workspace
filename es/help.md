# Solución de problemas y preguntas frecuentes

Busque su problema en Solución de problemas, o su pregunta en Preguntas frecuentes. Cada entrada indica primero lo que puede probar y enlaza con la página que tiene los detalles.

## Solución de problemas {#troubleshooting}

### El popup o la página de configuración se queda cargando {#stays-on-loading}

El proceso en segundo plano de la extensión dejó de responder. Desactive la extensión y vuelva a activarla. Su configuración se conserva.

**Desde la versión 0.3.4,** el popup y la página de configuración muestran en este caso el botón **Reiniciar la extensión**. Púlselo primero y vuelva a abrir la página. Si el botón no aparece o no lo soluciona, siga estos pasos.

1. Abra `chrome://extensions`.
2. Desactive **Session Workspace for AWS** y vuelva a activarla.
3. Abra de nuevo el popup o la página de configuración. Desde la versión 0.3.2, la propia página lo indica cuando ocurre («El proceso en segundo plano de la extensión no responde»).

No elimine la extensión. Al eliminarla se borra la configuración. Puede que también tenga que volver a iniciar sesión en AWS. Si la página sigue sin cargar, reinicie Chrome. Después, informe del problema como se explica en [Cómo informar de un problema](https://yacchi.github.io/session-workspace/es/help.html#report-problem).

### Un rol no se abre {#role-does-not-open}

Una causa es que la multisesión está desactivada en la Consola de AWS. El popup muestra entonces «La multisesión está desactivada en esta Consola de AWS. Actívala para cambiar de rol.»

1. En la Consola de AWS, abra el menú de la cuenta, arriba a la derecha, y active la compatibilidad con multisesión. Al activarla no se cierra ninguna sesión.
2. Haga clic de nuevo en el rol en el popup.

Si aparece otro mensaje, indica qué comprobar. «La sesión desde la que cambias no está abierta» significa que debe abrir la pestaña de la sesión desde la que se cambia. «AWS indica que la sesión desde la que cambias no puede asumir este rol» significa que el `source_profile` del perfil no puede asumir ese rol. Consulte [Primeros pasos](https://yacchi.github.io/session-workspace/es/getting-started.html#multi-session).

### La sesión ha caducado {#session-expired}

Cuando una sesión caduca, la página muestra el botón **Reanudar este rol**. La extensión no renueva las sesiones por sí sola.

1. Haga clic en **Reanudar este rol** en la página caducada, o haga clic en el perfil en el popup.
2. Si se abre una ventana de inicio de sesión de IAM Identity Center, apruebe allí. El rol se reanudará.

Si el botón no aparece, puede que esta opción esté desactivada. Consulte [Cambios en la Consola de AWS](https://yacchi.github.io/session-workspace/es/settings.html#console).

### Falta un rol en la lista o está desactualizado {#roles-missing}

Compruebe estos puntos en orden.

1. **Filtro por etiqueta.** El popup muestra solo los perfiles de la etiqueta pulsada. Pulse la misma etiqueta de nuevo para quitar el filtro. Una etiqueta configurada como **Mostrar solo al buscar** mantiene sus perfiles ocultos hasta que busque o elija la etiqueta.
2. **Obtener de nuevo.** En la página de configuración, en **Providers**, pulse **Obtener todos**, o **Obtener** en un Provider. La lista también se vuelve a obtener al abrir el popup o la página de configuración, si ha pasado el tiempo indicado en [Cuándo se vuelven a obtener los Providers](https://yacchi.github.io/session-workspace/es/settings.html#cache).
3. **Error del Provider.** Si el popup muestra «No se pudo obtener la configuración», o **Última obtención** indica un fallo, abra **Diagnóstico** en la página de configuración. Allí se explica por qué falló.

Para las reglas de etiquetas, consulte [Personalizar la lista](https://yacchi.github.io/session-workspace/es/customize.html#tag-rules).

### Falla la obtención desde IAM Identity Center o S3 {#fetch-fails}

Abra la sección **Diagnóstico** de la página de configuración. Muestra cada solicitud y el motivo por el que se rechazó una configuración obtenida.

1. Con **Sesión del portal**, la URL de inicio debe tener la forma `https://ssoins-….portal.<region>.app.aws`. Una URL de inicio con `awsapps.com` necesita **OIDC**.
2. En un objeto de S3, **Región del bucket** debe ser la región donde está el bucket.
3. En un objeto de S3, los patrones del conjunto de permisos se prueban de izquierda a derecha. Se usa el primero que coincida con exactamente uno de los conjuntos de permisos asignados a usted. Un patrón sin coincidencias se omite. La obtención falla si un patrón coincide con varios conjuntos de permisos, o si ningún patrón coincide con ninguno.

Para cada ajuste, consulte [Providers: IAM Identity Center](https://yacchi.github.io/session-workspace/es/providers.html#identity-center).

### La configuración no se sincroniza, o al guardar se detiene {#settings-not-synced}

- **Al guardar se detiene y pide actualizar la extensión.** Otro dispositivo escribió la configuración sincronizada con una versión más nueva de la extensión. Actualice la extensión en este dispositivo. Después, la sincronización continúa.
- **Algunos elementos no se sincronizan.** Chrome sync tiene un límite de 96 KB, compartido por el archivo de configuración y el script. En **Uso de la sincronización**, en la página de configuración, puede ver cuánto se usa. Lo que no cabe se queda solo en este navegador.
- **No se sincroniza nada.** La sincronización solo está activa si eligió **Chrome sync** en **Sincronización de la configuración**. Consulte [Sincronizar la configuración](https://yacchi.github.io/session-workspace/es/settings.html#sync).

### Se alcanzó el límite de sesiones abiertas {#session-limit}

AWS permite como máximo cinco sesiones a la vez, incluida la que usó para iniciar sesión. El popup también lo indica: «AWS permite cinco sesiones a la vez».

1. En la Consola de AWS, cierre sesión en una de las sesiones.
2. Vuelva a cambiar al rol.

### Un enlace muestra el selector de sesiones {#session-chooser}

Cuando un enlace de la Console no indica para qué cuenta es, AWS muestra su selector de sesiones. Si solo hay una sesión abierta, AWS normalmente lo omite y abre el enlace en esa sesión, aunque fuera para otra cuenta. **Esta extensión muestra el selector también en ese caso**, para que no trabajes en la cuenta equivocada.

- **Para usar una sesión de la lista**, elígela. Se abre la página que querías.
- **Para usar otro rol**, pulsa **Elegir un rol** en la página y elígelo en la ventana emergente.

Si no hay ninguna sesión abierta, aparece la página de inicio de sesión de AWS como siempre. Un enlace que indica la cuenta se abre sin preguntar si tienes una sesión de esa cuenta.

Para volver al comportamiento original de AWS, desactiva **Mostrar el selector de sesiones para los enlaces sin cuenta, aunque solo haya una sesión** en la página de configuración ([lista de cambios](https://yacchi.github.io/session-workspace/es/settings.html#console)).

### Cómo informar de un problema {#report-problem}

1. Abra [Informar de un problema](https://yacchi.github.io/session-workspace/es/report.html) y escriba qué ha pasado. No hace falta iniciar sesión ni tener una cuenta de GitHub.
2. Si la página de configuración se abre, vaya a **Diagnóstico**. En **Compartir el estado de esta extensión**, pulse **Copiar** y pegue el texto en la página del informe.
3. Pulse **Enviar** y anote el número de recepción. Si también abre un issue público en [GitHub](https://github.com/yacchi/session-workspace/issues), escriba ese número en lugar de adjuntar el informe.

Lo que envíe no se publica. Solo lo recibe el autor, lo usa únicamente para investigar el problema y se elimina automáticamente a los 90 días. En el informe, los nombres de perfiles, cuentas, roles y usuarios se sustituyen por nombres ficticios como `profile-1`. No contiene credenciales ni tokens. **Hasta la versión 0.3.2, el informe contiene los nombres reales.** La página no lo acepta: envíe solo la descripción del problema y no pegue ese texto en un issue público. Más información en [Privacidad](https://yacchi.github.io/session-workspace/es/privacy.html#problem-reports).

## Preguntas frecuentes {#faq}

### ¿En qué se diferencia de AESR, y puedo cambiarme? {#aesr}

Session Workspace lee su configuración de AESR tal cual, con las mismas claves, así que puede pegarla sin cambios. La principal diferencia es que cada rol se abre como su propia sesión de la Consola de AWS mediante el inicio de sesión con multisesión de AWS. Mientras lo prueba, puede tener instaladas ambas extensiones a la vez. Consulte [Cambiarse desde AESR](https://yacchi.github.io/session-workspace/es/aesr.html).

### ¿Puedo usar mi `~/.aws/config` tal cual? {#aws-config}

Sí. Péguelo en **Archivo de configuración** en la página de configuración y haga clic en **Activar configuración**. Los perfiles de inicio de sesión único se abren cuando conecta un Provider de IAM Identity Center. No pegue `~/.aws/credentials`, porque la extensión no usa claves de acceso. Consulte [Primeros pasos](https://yacchi.github.io/session-workspace/es/getting-started.html).

### ¿Puedo abrir varios roles de la misma cuenta? {#same-account-roles}

Sí. Un rol de la misma cuenta se abre junto al que está usando, o en su lugar. El popup pregunta cuál, salvo que haya elegido un comportamiento predeterminado en la página de configuración. Consulte [Roles de la misma cuenta](https://yacchi.github.io/session-workspace/es/settings.html#same-account).

### ¿Guarda credenciales, y adónde van mis datos? {#data}

No guarda credenciales de roles ni ningún secreto de larga duración. El método OIDC guarda un token de acceso válido durante una hora aproximadamente, solo en la memoria de la sesión. Los perfiles y la configuración los guarda Chrome en este dispositivo. Si elige **Chrome sync** en **Sincronización de la configuración**, el archivo de configuración y el script también se guardan en Chrome sync, en su cuenta de Google. Los datos solo se envían a AWS, al bucket de S3 o al servicio local que configure, y a `127.0.0.1` en su equipo. Los datos llegan a un servicio de IA solo cuando pulsa **Copiar mensaje** y lo pega usted mismo, o ejecuta **Pedírselo a un agente de IA** con un agente que elija. Consulte [Privacidad](https://yacchi.github.io/session-workspace/es/privacy.html).

### ¿Qué permisos pide y por qué? {#permissions}

Los permisos y los hosts para los que se usan están en el [README](https://github.com/yacchi/session-workspace#network-access-and-permissions). La extensión pide a Chrome acceso a un host de Provider solo cuando guarda o conecta ese Provider.

### ¿Funciona en Edge, Brave o Firefox? {#browsers}

La extensión está publicada para Chrome 127 o posterior. Esta web no dice que funcione en otros navegadores, así que use Chrome.

### ¿Renueva las sesiones automáticamente? {#renew}

No. La renovación automática se eliminó en la versión 0.3.0. La extensión nunca abre una nueva sesión de AWS que usted no haya pedido. Cuando una sesión caduca, pulse **Reanudar este rol**. Consulte [Cambios en la Consola de AWS](https://yacchi.github.io/session-workspace/es/settings.html#console).

### ¿Puedo compartir la configuración con mi equipo? {#team}

Sí, de dos maneras. Su equipo puede leer un archivo INI de S3 a través de un Provider de IAM Identity Center; consulte [Qué poner en S3 o en el servicio local](https://yacchi.github.io/session-workspace/es/providers.html#what-to-publish). Un administrador también puede publicar una configuración para la organización, en la que algunos ajustes quedan fijados y los miembros no pueden cambiarlos. Consulte [Para administradores](https://yacchi.github.io/session-workspace/es/admin.html).

### ¿Es gratuita, y el código es abierto? {#free}

Sí, es gratuita, y el código fuente es abierto bajo la licencia MIT. El código está en [GitHub](https://github.com/yacchi/session-workspace).

### ¿Cómo me cambio a otro equipo, o hago una copia de seguridad de la configuración? {#backup}

Elija **Chrome sync** en **Sincronización de la configuración** en la página de configuración. Entonces el archivo de configuración y el script llegan a sus otros dispositivos. Sin sincronización, copie el texto de **Archivo de configuración** y de **Script** en archivos que guarde. Consulte [Sincronizar la configuración](https://yacchi.github.io/session-workspace/es/settings.html#sync).

### Configuración recomendada según la situación {#recommended-setup}

Busque su situación en la tabla. El enlace lleva a la página con los pasos.

| Situación | Qué usar | Más información |
| --- | --- | --- |
| Se cambia desde AESR | Pegar la configuración de AESR tal cual | [Cambiarse desde AESR](https://yacchi.github.io/session-workspace/es/aesr.html) |
| Tiene un `~/.aws/config` | Pegarlo en **Archivo de configuración** | [Primeros pasos](https://yacchi.github.io/session-workspace/es/getting-started.html) |
| Su empresa usa IAM Identity Center | Un Provider de IAM Identity Center | [Providers: IAM Identity Center](https://yacchi.github.io/session-workspace/es/providers.html#identity-center) |
| Su equipo comparte una configuración desde S3 | Un archivo INI en S3, leído a través de un Provider de IAM Identity Center | [Qué poner en S3 o en el servicio local](https://yacchi.github.io/session-workspace/es/providers.html#what-to-publish) |
| Un administrador lo despliega en toda la organización | `organization.json` en S3, entregado mediante código de configuración, política de Chrome o archivo de configuración | [Para administradores](https://yacchi.github.io/session-workspace/es/admin.html) |
| Su propia herramienta genera los perfiles | Un servicio local nativo en `127.0.0.1` | [Providers](https://yacchi.github.io/session-workspace/es/providers.html#native-local-service) |
| Tiene muchos roles y quiere acotarlos | Etiquetas y script | [Personalizar la lista](https://yacchi.github.io/session-workspace/es/customize.html) |
