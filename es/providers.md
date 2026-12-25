# Providers

Un provider es una fuente de perfiles. Añade uno en **Providers** en la página de configuración. Todos los providers habilitados se combinan con la configuración manual y pasan por el [script](https://yacchi.github.io/session-workspace/es/customize.html) para producir la configuración efectiva.

| Tipo | Lee | Inicio de sesión |
| --- | --- | --- |
| [IAM Identity Center](https://yacchi.github.io/session-workspace/es/providers.html#identity-center) | Las cuentas y roles que tienes asignados, un objeto de S3, o ambos | Aprovecha la sesión del portal de acceso, u OIDC |
| [Servicio local nativo](https://yacchi.github.io/session-workspace/es/providers.html#native-local-service) | Un endpoint en 127.0.0.1 | No |
| [Proyectos de AWS (Builder ID)](https://yacchi.github.io/session-workspace/es/providers.html#aws-projects-builder-id) | Los proyectos en los que este navegador tiene la sesión iniciada | Sin token |

## La lista de Providers

Encima de la lista, en la página **Providers**, están **Obtener todos** y **Añadir Provider**. Debajo de la lista, **Configuración de Providers** contiene dos ajustes:

- **Detectar portales de IAM Identity Center abiertos** (`detect_open_portals`): si hay abierto en una pestaña un portal de IAM Identity Center que aún no está configurado, una insignia en el icono de la barra y una línea en el popup ofrecen añadirlo como Provider. **Añadir** pide el nombre de la sso-session y luego guarda y conecta en un solo paso. **No añadir** cierra la oferta para ese portal.
- **Minutos hasta volver a obtener la lista** (`provider_cache_max_age_minutes`): consulta [Cuándo se vuelven a obtener los Providers](https://yacchi.github.io/session-workspace/es/settings.html#cache).

La lista de Providers

Para saber qué poner en un objeto de S3 o detrás de un servicio local, consulta [Qué poner en S3 o en el servicio local](https://yacchi.github.io/session-workspace/es/providers.html#what-to-publish).

La extensión solo pide a Chrome un host cuando guardas o conectas un provider que lo necesita. Los hosts y para qué se usa cada uno figuran en el [README](https://github.com/yacchi/session-workspace#network-access-and-permissions).

## IAM Identity Center {#identity-center}

### Configuración

Añadir un provider de IAM Identity Center

Elige **IAM Identity Center** como **Tipo** y rellena:

- **Nombre**: el nombre que se muestra en la lista. Renombrar un provider conserva su autorización y los datos obtenidos.
- **sso-session**: se elige entre las secciones `[sso-session …]` de la configuración manual. Aporta la URL de inicio (`sso_start_url`) y la región (`sso_region`). Para cambiarlas, cambia la configuración manual.
- **Método de conexión**: **Sesión del portal** (predeterminado) u **OIDC**. Consulta más abajo.
- **Orígenes de datos**: **API de Identity Center (cuentas y roles)**, **Objeto de S3**, o ambos. Con ambos, el script recibe dos fuentes de este provider.
- **URI de S3**: solo con **Objeto de S3**. `s3://<bucket>/<key>` o `https://<bucket>.s3.<region>.amazonaws.com/<key>`.
- **Región del bucket**: solo con **Objeto de S3**. Si guardas con una región equivocada, la extensión te indica dónde está el bucket y no guarda.
- **ID de cuenta** y **Conjunto de permisos**: solo con **Objeto de S3**. La cuenta y el conjunto de permisos del rol que lee el objeto. El conjunto de permisos puede ser un patrón (consulta [Patrones de conjuntos de permisos](https://yacchi.github.io/session-workspace/es/providers.html#permission-set-patterns)).

En los detalles del provider, la URL de inicio es un enlace al portal de acceso de AWS.

### URL de S3 {#s3-url}

Escribe la **URL de S3** como `s3://<bucket>/<clave>` o `https://<bucket>.s3.<región>.amazonaws.com/<clave>`. Al guardar, Chrome solo pide acceso al host de ese bucket. La región predeterminada es la `sso_region` de la sso-session; si la URL incluye una región, se usa esa.

La clave puede contener variables que se sustituyen por los valores del usuario que ha iniciado sesión. Se sustituyen en cada obtención.

| Variable | Se sustituye por |
| --- | --- |
| `{sso_user_name}` | El nombre de usuario de IAM Identity Center |
| `{sso_email}` | El correo electrónico del usuario |
| `{sso_attr:<clave>}` | El valor de un atributo del usuario en IAM Identity Center |

Ejemplo: `users/{sso_user_name}/roles.ini`. No hay otras variables. Si un valor está vacío o contiene `/`, `{`, `}`, `*` o `?`, el objeto no se obtiene.

### Patrones de conjuntos de permisos {#permission-set-patterns}

El objeto de S3 se lee con el rol de un conjunto de permisos de la cuenta indicada (`sws_s3_account_id` y `sws_s3_role_name` en la sso-session). El conjunto de permisos se escribe como un patrón.

- `*` coincide con cualquier cadena de caracteres.
- Separa los patrones con comas; se admiten hasta 8.
- Los patrones se prueban de izquierda a derecha. Se usa el primero que coincide exactamente con uno de los conjuntos de permisos que tienes asignados. Un patrón sin coincidencias se omite.
- Si un patrón coincide con varios conjuntos de permisos, es ambiguo y el objeto de S3 no se obtiene. Acota el patrón.
- Si ningún patrón coincide, tampoco se obtiene nada. La pantalla muestra los conjuntos de permisos que tienes asignados.

### Una URL de S3 para cada conjunto de permisos {#s3-url-per-permission-set}

Para leer objetos distintos con el conjunto de permisos propio y con el de un grupo, activa **Usar una URL de S3 para cada conjunto de permisos** en el editor del Provider y rellena una fila por conjunto de permisos. En el archivo de configuración, escribe las URL en `sws_s3_url`, separadas por comas y en el mismo orden que los patrones de `sws_s3_role_name`.

```ini
sws_s3_role_name = User*, GroupDev
sws_s3_url = s3://example-bucket/users/{sso_user_name}/roles.ini, s3://example-bucket/groups/dev/roles.ini
```

- Solo se lee la URL emparejada con el patrón que se usó. Si no se puede leer, la obtención falla; no se prueba ninguna otra URL.
- Escribe una sola URL o tantas como patrones haya. Todas deben usar el mismo bucket y la misma región.
- Esto elige qué se lee; no restringe el acceso. Limita quién puede leer cada objeto con las políticas de los conjuntos de permisos o la política del bucket.
- Actualiza la extensión a la versión 0.4.1 o posterior en todos los navegadores antes de usar varias URL. Las versiones anteriores no leen un Provider así y rechazan por completo un `organization.json` que lo contenga.

### Claves del archivo de configuración {#ini-keys}

En una sección `[sso-session …]` de la configuración manual, estas claves describen el Provider. Una sección pegada que tenga alguna de ellas aparece en la lista de **Providers**, a la espera de conexión.

```ini
[sso-session corp]
sso_start_url = https://ssoins-example000000000.portal.us-east-1.app.aws
sso_region = us-east-1
sws_sources = s3
sws_s3_account_id = 111122223333
sws_s3_role_name = User*, GroupDev
sws_s3_url = s3://example-bucket/users/{sso_user_name}/roles.ini, s3://example-bucket/groups/dev/roles.ini
```

| Clave | Significado |
| --- | --- |
| `sws_sources` | Qué se lee: `identity-center`, `s3` o ambos separados por una coma. Si se omite, se leen ambos cuando hay una URL de S3; si no, solo `identity-center` |
| `sws_s3_url` | La URL de S3, o una por cada patrón de conjunto de permisos |
| `sws_s3_region` | La región del bucket. Solo hace falta si es distinta de `sso_region` y no figura en la URL |
| `sws_s3_account_id` | La cuenta del rol que lee el objeto |
| `sws_s3_role_name` | Los patrones de conjuntos de permisos, separados por comas |
| `sws_tags` | Etiquetas para todos los perfiles de este Provider |

### Sesión del portal (predeterminado) {#portal-session}

La extensión usa la sesión existente del navegador en el portal de acceso de AWS, sin registrar un cliente OIDC y sin almacenar tokens ni credenciales. Las credenciales de rol se obtienen de nuevo en cada uso.

- La URL de inicio debe tener la forma app.aws: `https://ssoins-….portal.<region>.app.aws`. La encuentras en `sso_start_url` en `~/.aws/config` o en la consola de IAM Identity Center. Con una URL de inicio `awsapps.com`, usa OIDC.
- **Connect** pide una sola vez permiso para el host del portal.
- Cuando una acción que inicias (**Connect**, hacer clic en un rol o **Fetch**) no encuentra una sesión del portal, el portal de acceso se abre en una ventana pequeña. Cuando inicias sesión, la ventana se cierra sola y la operación continúa.
- Las actualizaciones programadas nunca abren esa ventana.
- La página de configuración muestra cuánto le queda a la sesión del portal, y el popup también lo muestra cuando la sesión está a punto de caducar.
- Si la API propia del portal deja de responder como se espera, la página de configuración ofrece un cambio temporal a OIDC. Cambiar en cualquier sentido es siempre decisión tuya.

Con un proveedor de identidad SAML externo, el portal app.aws envía al IdP la URL ACS `https://<region>.sso.signin.aws/platform/saml/acs/…`. Si la aplicación SAML del IdP solo tiene `https://<region>.signin.aws.amazon.com/platform/saml/acs/…`, AWS rechaza el inicio de sesión después de que el IdP te haya autenticado. Añade la URL ACS en el lado del IdP, o usa una URL de inicio `awsapps.com` con OIDC.

### OIDC {#oidc}

1. Pulsa **Connect** en la página de configuración. La primera vez, Chrome pide los hosts de S3 y de IAM Identity Center y `http://127.0.0.1/*`, que recoge la redirección del inicio de sesión. Acéptalo.
2. El inicio de sesión de AWS se abre en una ventana pequeña. Inicia sesión y permite el acceso, o cierra la ventana para cancelar.
3. La página de configuración informa del resultado. Pulsa **Fetch**.

La extensión conserva únicamente el registro del cliente y un token de acceso que dura aproximadamente una hora, ambos en la memoria de la sesión, y nunca conserva un token de actualización. Cuando el token caduca, la siguiente acción que inicies abre la ventana de aprobación. Si tu inicio de sesión de IAM Identity Center o del IdP sigue activo, la ventana se cierra sola y la acción continúa. Las actualizaciones programadas nunca abren esta ventana.

### Solución de problemas

**Diagnósticos** en la página de configuración muestra el endpoint, el estado y la duración de cada petición, y por qué se rechazó una configuración obtenida. Para probar la cadena fuera de la extensión, usa `scripts/probe-identity-center.ts` en el [código fuente](https://github.com/yacchi/session-workspace).

## Servicio local nativo {#native-local-service}

Añadir un provider de servicio local nativo

Úsalo cuando tus propias herramientas (por ejemplo `aws sso login` y un pequeño servicio local) son las que gestionan la configuración.

1. En **Providers**, elige **Servicio local nativo** e introduce su URL.
2. Pulsa **Guardar y conectar**, luego **Connect** (Chrome pide `http://127.0.0.1/*`) y después **Fetch**.

El endpoint debe cumplir lo siguiente:

- exactamente `http://127.0.0.1:<port>/<path>`, solo `GET`, sin redirecciones
- `200` con la configuración, o `304` cuando no ha cambiado nada
- UTF-8, con un Content-Type de `text/plain`, `text/ini`, `text/x-ini`, `application/x-ini` o `application/json`
- opcionalmente con una cabecera de revisión `x-arw-revision: <token>`

Puede devolver un INI ya listo, o cualquier dato que tu script convierta en perfiles.

## Qué poner en S3 o en el servicio local {#what-to-publish}

### El mismo INI que `~/.aws/config`

Lo más sencillo es publicar un INI con el formato del archivo de configuración compartido de AWS (`~/.aws/config`), el mismo formato que puedes pegar en la configuración manual. No necesita script.

```ini
[profile prod-readonly]
role_arn = arn:aws:iam::111122223333:role/ReadOnly
source_profile = corp-identity
color = d13212
sws_tags = prod
```

Un perfil puede indicar un `source_profile` definido en otra fuente, como la configuración manual: todas las fuentes pasan juntas por el script.

- UTF-8, hasta 4 MiB.
- S3 acepta como Content-Type del objeto `text/plain`, `text/ini`, `text/x-ini`, `application/x-ini`, `application/json` o `application/octet-stream` / `binary/octet-stream` (lo que S3 asigna al subir sin tipo). Por ejemplo: `aws s3 cp aws-config.ini s3://example-bucket/aws-config.ini`.
- Un servicio local debe responder con `text/plain`, `text/ini`, `text/x-ini`, `application/x-ini` o `application/json`. Allí no se acepta `application/octet-stream`.

### Cualquier otro formato, leído por tu script

Lo que la extensión no pueda leer como INI se entrega a tu [script](https://yacchi.github.io/session-workspace/es/customize.html#the-script): declara `parseSource(source)` y devuelve los perfiles. `source.text` contiene el contenido, y `source.kind` y `source.identity` indican el origen (`s3` con su bucket y clave, o `loopback` con su endpoint).

Para un JSON como este:

```json
{ "roles": [
  { "name": "prod-admin", "arn": "arn:aws:iam::111122223333:role/Administrator" }
] }
```

añade esto al script:

```js
function parseSource(source) {
  if (source.kind !== "s3" || source.identity.key !== "roles.json") return null;
  return JSON.parse(source.text).roles.map((role) => ({
    name: role.name,
    values: { role_arn: role.arn, source_profile: "corp-identity" },
  }));
}
```

Devuelve `null` para todo lo que no sea tuyo. Pulsa **Probar sin guardar** para comprobar el resultado antes de guardar.

### Un servicio local mínimo

Sirve cualquier programa que entregue el archivo por HTTP en 127.0.0.1. Por ejemplo, con Python:

```sh
mkdir -p ~/aws-profiles && cp aws-config.ini ~/aws-profiles/config.txt
python3 -m http.server 8080 --bind 127.0.0.1 --directory ~/aws-profiles
```

Después usa `http://127.0.0.1:8080/config.txt` como URL. Nombra el archivo `.txt`: Python sirve `.txt` como `text/plain`, pero `.ini` como `application/octet-stream`, que un servicio local no puede usar.

## Proyectos de AWS (Builder ID) {#aws-projects-builder-id}

Añadir un provider de proyectos de AWS

Convierte los proyectos de tu inicio de sesión con Builder ID en perfiles, sin escribir un INI.

1. En **Providers**, elige **Proyectos de AWS (Builder ID)**.
2. Pulsa **Guardar y conectar**. Los proyectos se obtienen una vez de inmediato.

- No guarda ningún token. Lee `https://signin.aws.amazon.com/sessions/v1/connected-accounts` con el inicio de sesión de AWS del navegador.
- Cada proyecto se convierte en un perfil con `aws_account_id`, `role_name`, `aws_account_name` y `sws_source = projects`. Otros perfiles se encadenan a uno con `source_profile`.
- Cuando no has iniciado sesión, el provider muestra un enlace **Iniciar sesión** a `https://settings.aws.com/projects`, y la línea de estado del popup indica que la sesión no está iniciada. Los proyectos obtenidos más recientemente permanecen hasta la siguiente obtención correcta.
