# Cambios

## 0.7.0 (2027-01-02)

- **Ahora puedes escribir una condición que asigne una etiqueta, en Etiquetas en la página de configuración.** Por ejemplo, `` Account(`*prod*`) `` asigna la etiqueta a los roles de las cuentas cuyo nombre contiene prod. No hace falta un script. Consulta [Escribir una condición](https://yacchi.github.io/session-workspace/es/customize.html#tag-conditions).
- La configuración de la organización puede distribuir etiquetas con las mismas condiciones. Los miembros no tienen que adoptar un script.
- Las etiquetas `admin`, `poweruser` y `readonly` ahora salen de las condiciones de sus reglas en Etiquetas, no del script predeterminado. La actualización añade la condición una sola vez a tus reglas existentes y conserva sus colores y su orden. Si has editado el script, no cambia nada. Si habías eliminado estas reglas, las etiquetas ya no se asignan; vuelve a añadir las reglas si las necesitas.
- **Ahora puedes crear la configuración de tu organización con un formulario en este sitio.** Puedes empezar con tus propios ajustes actuales y ver el resultado sin guardar nada. Tus ajustes llegan a la página solo después de que los revises en la extensión y confirmes la entrega, y la página no los envía ni los guarda. Consulta [Crear los ajustes de la organización](https://yacchi.github.io/session-workspace/es/organization.html).

## 0.6.1 (2026-12-30)

- **Un enlace de configuración abre ahora los ajustes de la organización en la página de ajustes, donde apruebas, revisas y aplicas.** Antes se abría una página aparte. Al principio solo ves a dónde se conecta y una breve explicación. Los conjuntos de permisos y el bucket están en «Detalles». Los enlaces ya repartidos siguen funcionando.
- Al añadir un portal ya no se pierde el texto sin guardar del editor del archivo de configuración.

## 0.6.0 (2026-12-29)

- **Ahora basta con abrir un enlace de configuración para empezar a usar los ajustes de tu organización.** El administrador crea un enlace y lo comparte. Los miembros comprueban el destino, lo aprueban, revisan los ajustes y los aplican. No se guarda nada hasta que lo aprueban. Los códigos de configuración ya repartidos siguen funcionando. Puedes comprobar un enlace antes de enviarlo, sin guardar ni aplicar nada. Los ajustes también pueden estar en un bucket que ya tengas. Consulta [Crear un enlace de configuración](https://yacchi.github.io/session-workspace/es/setup-link.html).
- **Ahora puedes añadir un portal de IAM Identity Center abierto con solo pulsar «Añadir».** No hay que escribir un nombre ni rellenar detalles. Puedes cambiar el nombre después.
- Si en el portal tienes asignado el conjunto de permisos para leer los ajustes de tu organización, el popup ahora te los ofrece.
- Si los ajustes de tu organización dan un nombre al portal, el Provider que añadiste recibe ese nombre. Los nombres que hayas elegido tú no cambian.
- **Cuando la multisesión está desactivada, el popup ahora lo indica y puedes activarla con «Activar».** Las sesiones iniciadas se mantienen.
- Se ha corregido el parpadeo de la barra en la página de selección de sesión de AWS, que a veces impedía usarla, cuando había dos copias de esta extensión instaladas.

## 0.5.0 (2026-12-25)

- **La petición que copia «Pedírselo a un agente de AI» ocupa ahora unas pocas líneas en lugar de unas 500.** Así puedes ver lo que entregas. Los pasos y el programa puente se descargan de este sitio, y el programa se comprueba antes de ejecutarlo. Consulta [Configurar con un agente de IA](https://yacchi.github.io/session-workspace/es/ai.html).
- **Se ha corregido «Más usados» en el popup, que casi nunca contaba los perfiles que usabas.** El recuento se perdía cuando el popup se cerraba justo después de un cambio. Los cambios anteriores no se guardaron, así que se cuenta a partir del primer cambio tras la actualización.
- **Al abrir un enlace de cambio de rol (`https://signin.aws.amazon.com/switchrole?account=…&roleName=…`), el popup muestra ahora solo los roles de esa cuenta.** El rol que elijas se abre en la misma pestaña. Si el rol del enlace no está en tu configuración, puedes elegir otro rol de la misma cuenta. Si no has iniciado sesión en AWS, AWS quita la cuenta del enlace y la lista no se filtra.
- Se ha corregido que el popup rechazara todos los roles en una pestaña con un enlace a una cuenta que no está en tu configuración.
- **El popup muestra ahora cuándo hay una nueva versión lista, con un botón «Actualizar».** El navegador no aplica una actualización mientras se usa la extensión, así que podías seguir con una versión antigua sin saberlo. También puedes pulsar **Buscar actualizaciones**, debajo del número de versión en la página de configuración. Al actualizar se cierra esa página; guarda antes tus cambios.

## 0.4.1 (2026-12-25)

- **Corregido: se podían indicar varios conjuntos de permisos para leer S3, pero solo una URL de S3.** Ahora cada conjunto de permisos puede tener su propia URL. Con una misma configuración, quien tiene su propio conjunto de permisos lee su archivo y los demás, el de su grupo. Consulta [Providers](https://yacchi.github.io/session-workspace/es/providers.html#s3-url-per-permission-set). Actualiza todos los navegadores a la versión 0.4.1 antes de usar varias URL.

## 0.4.0 (2026-12-25)

- **Un enlace de la Console sin cuenta muestra ahora el selector de sesiones de AWS aunque solo haya una sesión abierta.** AWS abre ese enlace en esa sesión sin preguntar, aunque fuera para otra cuenta. Para volver a ese comportamiento, desactiva **Mostrar el selector de sesiones para los enlaces sin cuenta, aunque solo haya una sesión** en la página de configuración. Consulta la [ayuda](https://yacchi.github.io/session-workspace/es/help.html#session-chooser).
- Un enlace de inicio de sesión con número de cuenta (`https://<cuenta>.signin.aws.amazon.com/console`) ya no se abre en una sesión de otra cuenta.
- **Elegir un rol** y los nombres de Profile aparecen también en la nueva página de sesiones de AWS, «AWS sign-ins».

## 0.3.4 (2026-12-23)

- **Se corrigió que la extensión dejara de funcionar en otras pestañas cuando una pestaña de la Consola de AWS llevaba mucho tiempo en segundo plano.** Se quedaba esperando la respuesta de una pestaña que el navegador había suspendido.
- **Al pulsar un rol, la parte izquierda del popup muestra «Abriendo …» hasta que se abre.**
- El aviso que aparece cuando el proceso en segundo plano no responde tiene ahora el botón **Reiniciar la extensión**. Su configuración se conserva. Consulte [Solución de problemas](https://yacchi.github.io/session-workspace/es/help.html#stays-on-loading).

## 0.3.3 (2026-12-23)

- **Se corrigió que, al pulsar justo después de abrir la ventana emergente, se pudiera cambiar a un rol distinto del elegido.** Las sesiones abiertas se añaden al principio de la lista un momento después y desplazan las filas hacia abajo. Una fila que acaba de moverse ignora ahora el ratón durante medio segundo. Si al pulsar no ocurre nada, vuelva a pulsar.
- **Se corrigió el cambio a otro rol desde un rol al que llegan dos perfiles.** Al cerrar una sesión abierta con un perfil y abrir el mismo rol con el otro, la sesión podía conservar el nombre del primer perfil y ya no se podía cambiar al siguiente rol.
- **«Compartir el estado de esta extensión», en «Diagnóstico», ahora sustituye los nombres por nombres ficticios.** Perfiles, cuentas, roles, usuarios y otros nombres aparecen como `profile-1`, etc., y el mismo nombre recibe siempre el mismo sustituto. Si necesita los originales, elija «Incluir los nombres reales».
- «Diagnóstico» enlaza con una [página para informar de problemas](https://yacchi.github.io/session-workspace/es/report.html) al autor sin publicarlos. La extensión nunca envía el informe por sí sola.
- El aviso que aparece cuando el proceso en segundo plano no responde y «Diagnóstico» enlazan ahora con [Solución de problemas](https://yacchi.github.io/session-workspace/es/help.html).

## 0.3.2 (2026-12-22)

- **La ventana emergente muestra de inmediato la lista de roles guardada.** Antes esperaba la lista de sesiones de AWS, así que una respuesta lenta retrasaba todos los roles. Las sesiones abiertas se añaden a medida que llegan las respuestas.
- Cuando el proceso en segundo plano de la extensión no responde, la ventana emergente y la página de configuración ya no se quedan cargando. Muestran cómo recuperarla (desactivar la extensión y volver a activarla), la configuración guardada sigue visible y el informe de diagnóstico se puede guardar.
- La extensión ya no mantiene activo su proceso en segundo plano cuando no hace falta. Ya no se solicita el permiso `idle`.

## 0.3.1 (2026-12-21)

- **La tabla de la configuración efectiva se puede filtrar con los mismos botones de etiqueta que la ventana emergente.** Solo quedan los perfiles que tienen todas las etiquetas pulsadas, y los botones funcionan junto con el campo de búsqueda.
- La parte derecha de la página de configuración llega ahora hasta el borde inferior de la ventana; la versión pasó debajo del menú. Los controles sobre la tabla comparten una fila y el selector de columnas se puede plegar.
- Las explicaciones cortas de una o dos frases ya no se cortan antes de tiempo cuando hay espacio.
- En la lista de proveedores, la columna de etiquetas tiene el mismo ancho en todas las tarjetas.

## 0.3.0 (2026-12-21)

- **Ajustes de la organización.** Un administrador puede distribuir Providers, reglas de etiquetas y ajustes con un documento en un bucket de la cuenta de AWS de la organización (`session-workspace-<account>-<region>-an`). Cada elemento es «fijo» (los usuarios no pueden cambiarlo) o «recomendado» (un valor inicial). El lugar donde se lee lo indican la política administrada de Chrome, un código de configuración o un `[sso-session]` del archivo de configuración. Los usuarios revisan el contenido una vez antes de que se aplique por primera vez. Consulte la [página para administradores](https://yacchi.github.io/session-workspace/es/admin.html).
- **La identidad que lee S3 se puede escribir como una cuenta y un permission set.** Escriba `sws_s3_account_id` y `sws_s3_role_name` en el `[sso-session]`. El permission set puede ser un patrón como `User*, GroupDev`: los patrones se prueban de izquierda a derecha contra los permission sets que tiene asignados, y se usa el primero que coincide con exactamente uno. Las mismas pocas líneas pueden ir a todo un equipo.
- `sws_s3_profile` se retira. Si el archivo de configuración lo contiene, se reescribe con la cuenta y el permission set del perfil al que apuntaba. Cuando eso no es posible (por ejemplo, una cadena con `role_arn`), una advertencia muestra las nuevas claves.
- En el editor de Providers, con la conexión establecida, la cuenta y el permission set se pueden elegir en listas.
- Se elimina el comportamiento añadido en 0.2.1 que trataba el perfil de lectura como `default` cuando la configuración obtenida no tenía ninguno. Los perfiles con `sso_session` en la configuración obtenida son los puntos de partida de las cadenas.
- **Se elimina la renovación automática.** Una sesión caducada se reabre con el botón **Reanudar este rol** de la página caducada, o desde el popup, de modo que la extensión nunca emite una nueva sesión de AWS que usted no haya pedido. `sws_auto_renew` y `renew_before_minutes` se ignoran si existen.
- **Solo se sincronizan el archivo de configuración y el script.** Los Providers y los ajustes de visualización se reconstruyen desde el archivo de configuración en cada dispositivo. El orden, las columnas de la tabla y los proyectos de AWS ahora también se pueden escribir allí (`profile_order`, `effective_columns`, `aws_projects`). Lo que 0.2.x dejaba sincronizado se incorpora una vez en el primer inicio. Si los datos sincronizados los escribió una versión más reciente de la extensión, se detiene el guardado y la extensión pide que se actualice.
- **Se detecta un portal de IAM Identity Center abierto y se ofrece como nuevo Provider.** Con una URL de inicio de la forma `ssoins-….portal.<region>.app.aws`, `sso_region` se puede omitir.
- La lista de Providers se vuelve a obtener cuando se abre el popup o la página de ajustes y la lista es más antigua que la duración de la caché (60 minutos por defecto; configurable).
- **La página de ajustes se ha reorganizado.** El menú sigue el orden en que se construye una configuración, las etiquetas son una sola tabla (número de perfiles, arrastrar para reordenar) y las explicaciones son líneas breves junto a cada campo con enlaces a esta guía.
- Corregido: los perfiles escritos a mano a veces desaparecían de la lista después de guardar un Provider.
- La página de ajustes muestra la versión y enlaza a su release de GitHub. Con los pasos de [Verificar la versión instalada](https://yacchi.github.io/session-workspace/es/verify.html) puede comprobar que la versión de Chrome Web Store se compiló a partir del código de este repositorio.

## 0.2.1 (2026-12-18)

- Cuando hay varios Providers conectados, un nombre de `source_profile` ahora se busca solo entre los perfiles del Provider del que procede. Antes, un nombre usado por dos Providers (casi siempre `default`) podía iniciar una cadena de roles desde el perfil de la otra organización, y AWS rechazaba el cambio.
- El `default` de un Provider que no está escrito en su propia configuración ahora significa el perfil con el que el Provider lee su configuración, identificado por Identity Center, cuenta y permission set en lugar de por nombre.
- Los nombres de cuenta deducidos de los nombres de perfil se calculan por separado para cada Provider, de modo que los nombres de un Provider ya no aparecen en los perfiles de otro.

## 0.2.0 (2026-12-18)

- **Las etiquetas colorean la lista.** El script predeterminado etiqueta cada perfil como `admin`, `poweruser` o `readonly` según el nombre de su rol, y la sección Etiquetas de los ajustes da un color a esas etiquetas. Las reglas se añaden una vez y puede cambiarlas. Un color se puede escribir como código (`#c0392b`). Un ajuste decide si el color de una etiqueta prevalece sobre un `color` que indique el propio perfil, para configuraciones pegadas desde AESR.
- **Cada perfil lleva el nombre de su Provider como etiqueta.**
- **Elija varias etiquetas en el popup.** La lista muestra los perfiles que tienen todas ellas, y la selección se conserva al volver a abrir el popup. Se guarda solo en este dispositivo, de modo que un ordenador de trabajo y uno personal pueden empezar cada uno con sus propias etiquetas.
- **Ayuda junto a cada ajuste.** Un «?» junto a un ajuste abre una breve explicación con una animación de lo que hace.
- **Providers en el archivo de configuración.** Un Provider se puede declarar en una sección `[sso-session]`, y las reglas de etiquetas y los ajustes se guardan en la configuración como INI, de modo que un solo archivo describe toda la configuración.
- **Claves de S3 con variables.** Una URL de S3 puede contener el nombre o el correo del usuario que ha iniciado sesión (`{sso_user_name}`, `{sso_email}`, `{sso_attr:localpart}`); los detalles del Provider muestran la clave con ellos ya sustituidos.
- Ahora se informa de una obtención fallida en lugar de conservar en silencio los perfiles antiguos, y se leen los objetos de S3 almacenados como `binary/octet-stream`.
- Los textos de la pantalla se reescribieron con palabras sencillas, usando los nombres que usa AWS.

## 0.1.0 (2026-12-14)

La primera versión.
