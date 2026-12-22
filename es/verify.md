# Comprobar la versión instalada

## Por qué

La extensión se ejecuta en el mismo navegador que su inicio de sesión de AWS. Quien la audita, ya sea usted, el equipo de seguridad de su organización o una IA a la que pide revisar el código, necesita saber que el código que lee es el que ejecuta Chrome. Cada versión publicada en Chrome Web Store tiene una etiqueta `v<versión>` en el [repositorio del código](https://github.com/yacchi/session-workspace) y una [release](https://github.com/yacchi/session-workspace/releases) con los archivos compilados a partir de esa etiqueta, de modo que se pueden comparar con los archivos instalados.

## Qué demuestra y qué no

Si coinciden, queda demostrado que:

- la etiqueta apunta a un único commit del código fuente,
- un workflow de GitHub Actions de ese repositorio compiló el zip de la release a partir de ese commit y firmó una declaración que lo dice (el origen de la compilación), y
- los archivos instalados por Chrome tienen el mismo contenido que esa compilación.

No queda demostrado que:

- el código sea seguro. Eso se comprueba leyéndolo o auditándolo. Las bibliotecas que usa y las Actions del workflow forman parte de esa auditoría; las Actions están fijadas en `.github/workflows/actions.lock`.
- las herramientas de compilación, GitHub o Chrome Web Store no estén comprometidos. La comprobación muestra que las piezas concuerdan entre sí.
- una versión posterior sea igual. Compruebe cada versión que instale.

## Pasos

### 1. Encontrar la carpeta instalada

Abra `chrome://extensions`, active el **modo de desarrollador** y abra los **detalles** de la extensión para ver su ID (`ebjgfmbkkbcpofhpjhhonahibpplednf`) y su versión. Chrome guarda los archivos instalados en una carpeta con el nombre de la versión, dentro de su perfil (`Default` si no usa varios perfiles):

| Sistema | Carpeta |
| --- | --- |
| macOS | `~/Library/Application Support/Google/Chrome/Default/Extensions/<ID>/<versión>_0/` |
| Windows | `%LOCALAPPDATA%\Google\Chrome\User Data\Default\Extensions\<ID>\<versión>_0\` |
| Linux | `~/.config/google-chrome/Default/Extensions/<ID>/<versión>_0/` |

La carpeta `_metadata` que contiene es propia de Chrome y se excluye de la comparación.

### 2. Descargar las listas

En la [página de releases](https://github.com/yacchi/session-workspace/releases), abra la release de su versión (`v<versión>`) y descargue `FILES.sha256` y `FILES.normalized.sha256` en una misma carpeta. `FILES.sha256` tiene una línea por archivo de la compilación: su SHA-256 y su ruta. `session-workspace-<versión>.zip` es la propia compilación; descárguelo también si quiere comprobar su origen.

### 3. Comparar los archivos

Con [Node.js](https://nodejs.org/), descargue los dos scripts pequeños que leen las listas (están en el repositorio del código, así que puede leerlos antes) y ejecútelos en la carpeta que contiene `FILES.sha256`:

```sh
curl -O https://raw.githubusercontent.com/yacchi/session-workspace/main/scripts/file-hashes.mjs
curl -O https://raw.githubusercontent.com/yacchi/session-workspace/main/scripts/verify-installed.mjs
node verify-installed.mjs <carpeta de la extensión> FILES.sha256
```

El script enumera cada archivo `EQUIVALENT`, `MISMATCH`, `MISSING` o `EXTRA`, los cuenta y termina con `OK` y código de salida 0 solo si no hay archivos distintos, ausentes ni sobrantes. Chrome Web Store recodifica algunos archivos al publicarlos: los JSON se reformatean, los iconos PNG se recomprimen y `manifest.json` recibe `key` y `update_url`. El script los acepta como `EQUIVALENT` cuando el contenido es el mismo, y nada más.

Sin Node.js, en macOS o Linux, `shasum` comprueba la misma lista. Los archivos recodificados por la tienda salen como `FAILED`; todos los demás deben salir `OK`. No informa de los archivos que no están en la lista.

```sh
cd <carpeta de la extensión>
shasum -a 256 -c /path/to/FILES.sha256
```

La tienda recodifica los archivos JSON (`manifest.json` y `_locales/*/messages.json`) y los PNG de `icons/`.

### 4. Comprobar el origen de la compilación

Con la [GitHub CLI](https://cli.github.com/), compruebe el zip frente a su declaración de origen:

```sh
gh attestation verify session-workspace-<versión>.zip -R yacchi/session-workspace
```

Confirma que el zip lo compiló el workflow `release` de `yacchi/session-workspace`. La declaración solo cubre el zip. Para vincularla con las listas comparadas, descomprímalo en una carpeta vacía y ejecute `node verify-installed.mjs <esa carpeta> FILES.sha256`; debe terminar con `OK`.

La versión publicada también incluye la declaración de origen como archivo, `session-workspace-<versión>.zip.intoto.jsonl`. Para comprobar con ese archivo en lugar de obtener la declaración de GitHub, descárguelo en la misma carpeta que el zip y ejecute:

```sh
gh attestation verify session-workspace-<versión>.zip -R yacchi/session-workspace \
  --bundle session-workspace-<versión>.zip.intoto.jsonl
```

### 5. O compilarlo usted mismo

La compilación es reproducible: el mismo commit da los mismos archivos. El [README](https://github.com/yacchi/session-workspace#verifying-a-release) indica los comandos para compilar una etiqueta y comparar `dist/` con `FILES.sha256`.
