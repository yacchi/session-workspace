# Para administradores: configuración de la organización

Esta página se tradujo automáticamente. Prevalece la versión en inglés.

Una organización puede dar a todos los miembros la misma configuración inicial: ajustes, reglas de etiquetas, proveedores y un script, con algunos elementos fijos para que los miembros no puedan cambiarlos. La configuración es un archivo JSON, `organization.json`, en un bucket de S3 de una cuenta de AWS. A los miembros solo hay que decirles dónde encontrarlo.

## Cómo funciona

1. **Entrada.** Cuatro valores indican a la extensión dónde buscar: la URL de inicio de IAM Identity Center, su región, la cuenta propietaria del bucket y los nombres de los conjuntos de permisos que usan los miembros (separados por comas; `*` coincide con cualquier carácter; hasta 8). Se reparten como [enlace de configuración](https://yacchi.github.io/session-workspace/es/setup-link.html), como política administrada de Chrome o como líneas del archivo de configuración de AWS.
2. **Bucket.** La extensión lee `organization.json` del bucket `session-workspace-<id de cuenta>-<región>-an` de esa cuenta. Inicia sesión con el conjunto de permisos del propio miembro a través de IAM Identity Center y comprueba que la cuenta es la propietaria del bucket.
3. **Documento.** `organization.json` contiene ajustes, reglas de etiquetas, proveedores y un script. Cada ajuste es `recommended` (los miembros pueden cambiarlo) o `fixed` (no pueden). El script es la excepción: no se ejecuta hasta que cada miembro lo adopta en el editor de scripts.
4. **Una confirmación.** Antes de aplicar por primera vez un documento leído de un bucket, se pide al miembro que confirme una vez. Un documento entregado por política administrada de Chrome no necesita confirmación.

## Generar los valores

La página [Crear un enlace de configuración](https://yacchi.github.io/session-workspace/es/setup-link.html) toma los cuatro valores y produce el enlace de configuración, el JSON de la política administrada, las líneas del archivo de configuración y un esqueleto de `organization.json`. Todo se calcula en su navegador.

## 1. Crear el bucket

Cree el bucket en el espacio de nombres regional de la cuenta, para que el nombre quede reservado para su cuenta. En `us-east-1` omita `--create-bucket-configuration`. Mantenga activado el bloqueo de acceso público.

```bash
aws s3api create-bucket \
    --bucket session-workspace-210987654321-ap-northeast-1-an \
    --bucket-namespace account-regional \
    --region ap-northeast-1 \
    --create-bucket-configuration LocationConstraint=ap-northeast-1

aws s3 cp organization.json s3://session-workspace-210987654321-ap-northeast-1-an/organization.json
```

Los miembros llegan al archivo mediante un conjunto de permisos. Dé al conjunto de permisos (o a su política en línea) acceso de lectura al documento y nada más:

```json
{
    "Version": "2012-10-17",
    "Statement": [
        {
            "Effect": "Allow",
            "Action": "s3:GetObject",
            "Resource": "arn:aws:s3:::session-workspace-210987654321-ap-northeast-1-an/organization.json"
        }
    ]
}
```

Para usar un bucket que ya tienes, indica la URL de S3 del archivo de ajustes al crear el [enlace de configuración](https://yacchi.github.io/session-workspace/es/setup-link.html). Permite `s3:GetObject` sobre ese objeto a los conjuntos de permisos de los miembros. La política del navegador y el archivo de configuración de AWS solo funcionan con el bucket predeterminado.

## 2. Escribir organization.json

Suba el archivo al nivel superior del bucket con exactamente este nombre. Un ejemplo pequeño con un ajuste recomendado y otro fijo:

```json
{
    "version": 1,
    "settings": {
        "sameAccountEntry": {
            "strength": "recommended",
            "value": "ask"
        },
        "providerCacheMaxAgeMinutes": {
            "strength": "fixed",
            "value": 30
        }
    }
}
```

Al aplicar la configuración de la organización, los Providers de la organización también se conectan en el mismo paso. En `awsDeployment` de un Provider se puede omitir `method`; entonces vale `portal-session`. Escribe `"method": "oidc"` solo para un Provider que use OIDC. Este es un elemento de `providers` en `organization.json`:

```json
{
    "id": "org-data",
    "strength": "fixed",
    "kind": "s3",
    "name": "Organization",
    "sources": ["s3"],
    "region": "ap-northeast-1",
    "bucket": "session-workspace-210987654321-ap-northeast-1-an",
    "key": "profiles.ini",
    "awsDeployment": {
        "kind": "identity-center",
        "startUrl": "https://ssoins-example000000000.portal.ap-northeast-1.app.aws",
        "oidcRegion": "ap-northeast-1"
    },
    "fetchIdentity": null
}
```

Los proveedores, las reglas de etiquetas y un script van en el mismo archivo; las páginas [Proveedores](https://yacchi.github.io/session-workspace/es/providers.html) y [Dar forma a la lista](https://yacchi.github.io/session-workspace/es/customize.html) los describen. No escriba la clave `policy`: está reservada, y si la extensión no conoce una clave dentro de ella, pide al miembro que actualice.

## 3. Dar la entrada a los miembros

Elija cualquiera de estas opciones. Todas llevan al mismo sitio.

### Enlace de configuración

Envíe el enlace de la página [Crear un enlace de configuración](https://yacchi.github.io/session-workspace/es/setup-link.html). Los miembros lo abren y lo aprueban. Quien no pueda abrirlo puede pegarlo en la extensión, en **Opciones → Organización**. El mismo enlace sirve para todos.

### Archivo de configuración de AWS

Añada una sección como esta a `~/.aws/config`. No debe tener `sws_s3_url`, `sws_s3_region` ni `sws_s3_profile`. Cuando el miembro conecta ese proveedor de IAM Identity Center, aparece un botón para aplicar la configuración de la organización.

```ini
[sso-session org]
sso_start_url = https://d-1234567890.awsapps.com/start
sso_region = ap-northeast-1
sws_s3_account_id = 210987654321
sws_s3_role_name = SessionWorkspaceReader
```

### Política administrada de Chrome

El miembro no puede quitar una política administrada. La extensión lee la clave de política `organizationLocation` (un objeto con los mismos cuatro valores que el enlace de configuración). También acepta `organizationDocument`, el propio documento como texto JSON. El ID de la extensión es `ebjgfmbkkbcpofhpjhhonahibpplednf`.

#### Consola de administración de Google

Abra **Dispositivos → Chrome → Aplicaciones y extensiones**, seleccione la extensión y pegue esto en **Política para extensiones**:

```json
{
    "organizationLocation": {
        "Value": {
            "sso_start_url": "https://d-1234567890.awsapps.com/start",
            "sso_region": "ap-northeast-1",
            "sso_account_id": "210987654321",
            "sso_role_name": "SessionWorkspaceReader"
        }
    }
}
```

#### Windows e Intune

Escriba los valores en la ruta de política `3rdparty` de la extensión. Sirve un archivo `.reg`, una preferencia de directiva de grupo o un script de PowerShell de Intune:

```text
Windows Registry Editor Version 5.00

[HKEY_LOCAL_MACHINE\SOFTWARE\Policies\Google\Chrome\3rdparty\extensions\ebjgfmbkkbcpofhpjhhonahibpplednf\policy\organizationLocation]
"sso_start_url"="https://d-1234567890.awsapps.com/start"
"sso_region"="ap-northeast-1"
"sso_account_id"="210987654321"
"sso_role_name"="SessionWorkspaceReader"
```

#### macOS

Distribuya un perfil de configuración mediante su MDM. El tipo de payload es el dominio de preferencias administradas de la extensión:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>PayloadType</key>
    <string>Configuration</string>
    <key>PayloadVersion</key>
    <integer>1</integer>
    <key>PayloadIdentifier</key>
    <string>com.example.session-workspace</string>
    <key>PayloadUUID</key>
    <string>00000000-0000-0000-0000-000000000001</string>
    <key>PayloadDisplayName</key>
    <string>Session Workspace for AWS</string>
    <key>PayloadContent</key>
    <array>
        <dict>
            <key>PayloadType</key>
            <string>com.google.Chrome.extensions.ebjgfmbkkbcpofhpjhhonahibpplednf</string>
            <key>PayloadVersion</key>
            <integer>1</integer>
            <key>PayloadIdentifier</key>
            <string>com.example.session-workspace.chrome</string>
            <key>PayloadUUID</key>
            <string>00000000-0000-0000-0000-000000000002</string>
            <key>organizationLocation</key>
            <dict>
                <key>sso_start_url</key>
                <string>https://d-1234567890.awsapps.com/start</string>
                <key>sso_region</key>
                <string>ap-northeast-1</string>
                <key>sso_account_id</key>
                <string>210987654321</string>
                <key>sso_role_name</key>
                <string>SessionWorkspaceReader</string>
            </dict>
        </dict>
    </array>
</dict>
</plist>
```

Sustituya los identificadores y los UUID por los suyos.

## Qué ven los miembros {#member-view}

Sea cual sea la forma de la entrada, el miembro inicia sesión con IAM Identity Center y la extensión lee el documento. La primera vez muestra los valores y el miembro los aplica con una confirmación. Los valores **Fixed** ya no se pueden cambiar; los **Recommended** sí. Si la entrada está en una política administrada, los miembros no introducen nada y no pueden quitarla. Si el conjunto de permisos del miembro no coincide con los patrones, o no se encuentra ningún documento, la sección Organización de la página de ajustes lo indica.

El ID de cuenta, la URL de inicio y el conjunto de permisos de arriba son marcadores de posición.

### Interacción con la página de edición {#editor-screens}

La página [Crear los ajustes de la organización](https://yacchi.github.io/session-workspace/es/organization.html) puede pedir dos cosas a la extensión a partir de la versión 0.7.0. En ambos casos se abre una página de la extensión y sus ajustes no cambian.

- **Entregar tus ajustes.** Muestra primero todo lo que se entregaría a la página y solo lo entrega cuando pulsa el botón. Nunca incluye el script, el archivo de configuración que haya escrito, la lista de roles ni los datos de inicio de sesión. La página usa lo que recibe solo en su navegador, sin enviarlo ni guardarlo.
- **Vista previa del borrador.** Muestra cómo cambiarían los colores y la visualización de sus propios roles con el borrador. La lista de roles no se entrega a la página.
