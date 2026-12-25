# Página de ajustes

La página de ajustes mantiene sus textos breves. Los detalles se reúnen aquí. La mayoría de los elementos también se pueden escribir en la sección `[sws-settings]` del archivo de configuración con las claves que se indican abajo.

## Sincronizar los ajustes {#sync}

Elige dónde se guardan los ajustes: **Solo este navegador** o **Chrome sync**. Esta elección no se sincroniza.

### Qué se sincroniza

Chrome sync solo transporta dos cosas:

- el archivo de configuración
- el script

Los ajustes, las reglas de etiquetas, los ajustes de visualización y los Providers de IAM Identity Center y de proyectos de AWS están escritos en el archivo de configuración. Los demás dispositivos los reconstruyen a partir del archivo de configuración que reciben.

### Qué se queda en el dispositivo

- Los Providers de servicio local
- Los Providers de S3 que no indican la cuenta ni el conjunto de permisos con los que leer
- Los Providers que no se pudieron escribir en el archivo de configuración (por ejemplo, porque el nombre ya está en uso)
- Las credenciales (tokens de acceso, secretos de cliente OIDC, credenciales temporales de AWS)
- El registro de diagnóstico, la lista de sesiones y los cambios en curso
- La posición de la ventana de aprobación y el último elemento abierto en la página de ajustes
- Lo que obtuvo cada Provider y el registro de obtenciones (vuelve a obtenerlo con Fetch)

### Tamaño

Chrome sync tiene un límite de tamaño. El archivo de configuración y el script comparten un único límite, que la página muestra como «Total usado / 96 KB». Los tamaños se miden después de comprimir.

Si no hay espacio suficiente, el elemento no se sincroniza y se guarda solo en este navegador. Otras extensiones y dispositivos también usan el mismo espacio de Chrome sync.

### Datos de una versión más reciente

Si los datos sincronizados los escribió una versión de la extensión más reciente que la que usas, este navegador no los sobrescribe. Se rechaza el guardado y la página te pide actualizar la extensión. Tras actualizar, la sincronización continúa con los datos más recientes.

### Copias de versiones anteriores

Hasta la 0.2.x, los ajustes, las reglas de etiquetas y los Providers se sincronizaban como elementos separados. Tras la actualización, esas copias antiguas se importan una vez al archivo de configuración y después se eliminan del área de sincronización.

### Volver atrás

Al volver a **Solo este navegador**, los ajustes sincronizados se copian a este navegador. La copia sincronizada se conserva para que otros dispositivos puedan seguir usándola.

## Roles en la misma cuenta {#same-account}

Esto es lo que ocurre al elegir otro rol de la misma cuenta que la pestaña que estás viendo. Si eliges un rol de otra cuenta, se abre una sesión más, como siempre.

### Desde dónde empieza el cambio

De forma predeterminada, el cambio parte de la sesión de `source_profile`, como en `~/.aws/config`. Si activas **Cambiar desde una sesión abierta de la misma cuenta** (`same_account_switching`) y la sesión de `source_profile` no está abierta pero sí exactamente una sesión de la misma cuenta, el cambio parte de esa.

Esto no añade permisos. La solicitud es la misma que envía la página de cambio de rol de AWS, y que funcione lo decide la política de confianza del rol.

### Al elegir otro rol

**Al elegir otro rol de la misma cuenta** (`same_account_entry`) define el comportamiento.

| Valor | Comportamiento |
| --- | --- |
| `ask` (predeterminado) | Pregunta cada vez si añadir o reemplazar, porque reemplazar cierra una sesión. |
| `add` | El comportamiento habitual de AWS. Cada rol se abre como sesión propia, así que hay una sesión más. |
| `replace` | Cierra la sesión que estás viendo, cambia y vuelve a abrir la página actual en la nueva sesión. El número de sesiones no aumenta. |

Al reemplazar también se cambia desde la sesión de origen, por lo que los roles no necesitan confiar entre sí.

Si elegiste **Recordar esta elección** en el cuadro de confirmación, puedes cambiarla aquí.

Elegir otro rol de la misma cuenta

## Cambios en la AWS Console {#console}

Son los cambios que la extensión hace en las páginas de la AWS Console. Cada uno se puede desactivar por separado. En el archivo de configuración, usa estas claves en `[sws-settings]`.

Las ocho están activadas de forma predeterminada.

| Elemento | Clave | Qué hace |
| --- | --- | --- |
| Teñir la cabecera con el color del Profile | `console_header_tint` | Si el Profile al que cambiaste tiene color, la cabecera de la Console toma ese color. |
| Mantener la pestaña que ves al cerrar sesión | `console_quiet_sign_out` | Tras cerrar sesión, AWS pasa al selector de sesiones. Esto hace ese paso en una pestaña en segundo plano y deja tu página como estaba. |
| Evitar que el menú de cuenta se corte en japonés | `console_japanese_menu_fit` | En japonés, el menú de cuenta de AWS no cabe en su ancho y los botones del borde obligan a desplazarse. Esto ensancha el menú hasta su contenido. |
| Agrupar las pestañas de la Console por cuenta | `console_tab_grouping` | Pone las pestañas de cada cuenta en un grupo de pestañas. Activado de forma predeterminada. El nombre del grupo es `aws_account_name` o, si no hay, el alias de la cuenta; las cuentas sin nombre no se agrupan. Las pestañas de grupos creados por ti no se mueven. |
| Mostrar los nombres de Profile en el selector de sesiones | `console_session_chooser_names` | El selector de sesiones de AWS muestra las sesiones como número de cuenta y nombre de rol. Esto añade el nombre del Profile al principio de cada tarjeta. El texto de AWS no cambia. |
| Mostrar el selector de sesiones para los enlaces sin cuenta, aunque solo haya una sesión | `console_ask_before_sole_session` | Cuando un enlace de la Console no indica la cuenta y solo hay una sesión abierta, AWS lo abre en esa sesión sin preguntar, aunque fuera para otra cuenta. Esta opción muestra antes el selector de sesiones de AWS. Consulta la [ayuda](https://yacchi.github.io/session-workspace/es/help.html#session-chooser). |
| No pasar a otra sesión al cerrar el cuadro de sesión caducada | `console_signed_out_dialog_guard` | Cuando una sesión caduca, AWS muestra un cuadro; hacer clic fuera o pulsar Esc te lleva a otra sesión sin preguntar. Esto lo desactiva. Al pulsar «Iniciar sesión de nuevo», se recarga la misma página. |
| Mostrar un botón de reanudar en las páginas caducadas | `console_resume_prompt` | Muestra el botón «Reanudar este rol» en una página cuya sesión caducó. No ocurre nada hasta que lo pulsas. Con esta opción desactivada, aún puedes reabrir el perfil desde el popup. |

El botón de reanudar en una página caducada

## Cuándo se vuelven a obtener los Providers {#cache}

La lista de Providers (cuentas y roles) se vuelve a obtener:

- al abrir el popup o la página de ajustes, si desde la última obtención ha pasado más que el **Tiempo hasta volver a obtener la lista**
- justo después de iniciar sesión o conectar
- justo después de que se rechace un cambio de rol porque el rol no te está asignado
- siempre que pulses **Fetch**

El tiempo es **Minutos hasta volver a obtener la lista** (`provider_cache_max_age_minutes`). El valor predeterminado es 60 minutos y el mínimo, 10. Elige **Solo manual** para desactivar la actualización por tiempo anterior.

## Apariencia {#appearance}

- **Tema** (`theme`): según el navegador, claro u oscuro.
- **Idioma** (`locale`): según el navegador, o un idioma concreto.
- **Orden** (`profile_order`): el orden de los Profiles en el popup: por nombre, por frecuencia de uso o por `sws_priority`. Con `sws_priority` se aplican los pesos de las [reglas de etiquetas](https://yacchi.github.io/session-workspace/es/customize.html#tag-rules).
- **Columnas** (`effective_columns`): las columnas de la tabla de la [configuración efectiva](https://yacchi.github.io/session-workspace/es/customize.html#effective-configuration).
- **Dar prioridad al color de la etiqueta sobre el color del Profile** (`prefer_tag_color`): si está activado, un Profile que cumple una regla de etiqueta con color toma el color de la regla aunque tenga su propio `color`. Úsalo cuando todos los Profiles tienen `color`. Los pesos de orden no cambian.

## Actualizar la extensión {#update}

El navegador descarga las versiones nuevas por sí solo, pero no las aplica mientras se usa la extensión. Cuando hay una lista, el popup muestra su número y el botón **Actualizar**.

Para comprobarlo tú, pulsa **Buscar actualizaciones** debajo del número de versión, al final de la página de configuración. Al actualizar se cierra la página de configuración, así que guarda antes tus cambios.
