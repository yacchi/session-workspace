# Dar forma a la lista

## Etiquetas

Las etiquetas clasifican los perfiles, y una etiqueta no hace nada por sí sola hasta que configuras reglas en **Etiquetas** en la página de configuración. Una etiqueta sale del nombre de un rol o de una cuenta solo cuando una regla de abajo tiene una condición.

### Escribir etiquetas

- En el INI, ponlas en `sws_tags`, separadas por comas. Una etiqueta tiene de 1 a 32 caracteres entre letras minúsculas, dígitos, `.`, `_` y `-`, y empieza por una letra o un dígito. Una etiqueta no válida se descarta con una advertencia; se conservan como máximo 16.
- En el script, `arw.tag(tag, match)` aplica `tag` a cada perfil que `match` seleccione. `match` puede ser un nombre de perfil, una RegExp que se prueba contra el nombre, o una función que recibe el perfil. Las etiquetas puestas por otras líneas se conservan.

### Reglas de etiquetas {#tag-rules}

La sección **Etiquetas** es una sola tabla. Primero van las etiquetas con regla, en el orden de las reglas. Debajo van las etiquetas sin regla, cada una con un botón **Añadir regla**. La columna **Perfiles** cuenta los perfiles que tienen la etiqueta en la [configuración efectiva](https://yacchi.github.io/session-workspace/es/customize.html#effective-configuration). Puede haber hasta 32 reglas. Una regla tiene:

- **Asignar si** (versión 0.7.0 o posterior): asigna la etiqueta automáticamente a los roles que cumplen una condición. Vacío significa que no se asigna automáticamente. Consulta [Escribir una condición](https://yacchi.github.io/session-workspace/es/customize.html#tag-conditions).
- **Aparición en la lista**: **Mostrar siempre** (el valor predeterminado) o **Mostrar solo al buscar**. Un perfil con una etiqueta que solo se lista al buscar no aparece en el popup hasta que buscas o eliges la etiqueta.
- **Color**: para un perfil con la etiqueta que no tenga `color` propio.
- **Peso de orden (sws_priority)**: se usa como `sws_priority` (de −1000000 a 1000000) cuando el popup se ordena **Por sws_priority**.

Las reglas se leen de arriba abajo; si se aplican varias, gana la de más arriba. Para cambiar el orden, arrastra el asa (⋮⋮) a la izquierda de la fila, usa los botones **↑** y **↓**, o pulsa Alt+↑ y Alt+↓ con el foco en el asa. Este orden es el de las secciones `[sws-tag]` del archivo de configuración y se sincroniza con él. El `color` y el `sws_priority` propios de un perfil prevalecen sobre cualquier regla.

La tabla de reglas de etiquetas

En el popup, cada etiqueta con regla tiene un botón. Al pulsarlo se listan solo los perfiles con esa etiqueta; al pulsarlo de nuevo se quita el filtro.
Si activas **Dar prioridad al color de la etiqueta sobre el color del Profile** (`prefer_tag_color`), un Profile que cumple una regla de etiqueta con color toma el color de la regla aunque tenga su propio `color`. Úsalo cuando todos los Profiles tienen `color`. Los pesos de orden no cambian.

Filtrar por etiqueta

### Escribir una condición {#tag-conditions}

Escribe la condición en el campo bajo el nombre de la etiqueta, o como `match` en la sección `[sws-tag]` del archivo de configuración.

```
Account(`*prod*`) && Role(`*Admin*`)
Account(`*prod*`, `111122223333`) && !Role(`*ReadOnly*`)
```

- `Account` se compara con el nombre de la cuenta. Si son exactamente 12 dígitos, se compara con el ID de la cuenta.
- `Role` se compara con el nombre del rol.
- Pon cada nombre entre `` ` `` o `"`. Separa varios nombres con comas; basta con que coincida uno. `*` es cualquier texto, y no se distinguen mayúsculas y minúsculas.
- `&&` es y, `||` es o, `!` es no. Los paréntesis agrupan condiciones.

Las condiciones se aplican después del script. Solo añaden etiquetas y nunca quitan una puesta en otro lugar. Las reglas predeterminadas `admin`, `poweruser` y `readonly` también usan condiciones. Si has editado el script, el etiquetado de tu copia sigue funcionando igual. Para una selección que una condición no puede expresar, usa `arw.tag` en el script.

## El script {#script}

Todas las fuentes pasan por un único script de JavaScript que las convierte en perfiles y decide sus nombres, colores, etiquetas y filtrado. Se instala un script predeterminado y nunca tienes que tocarlo. Para cambiar algo, edítalo en **Script** y pulsa **Probar sin guardar** para ver antes el resultado con tu configuración real.

El script y su ejecución de prueba

Los tipos están en [`examples/script.d.ts`](https://github.com/yacchi/session-workspace/blob/main/examples/script.d.ts) y se muestran junto al editor. Si guardas ese archivo junto a tu script, tu editor lo comprueba por ti.

### Dar forma al popup

Además de `pipeline`, un script puede declarar dos funciones opcionales:

- `controls(context)` devuelve hasta 6 interruptores y selectores que se muestran en el panel izquierdo del popup. Sus estados se guardan solo en este navegador.
- `visibleProfiles(profiles, context)` devuelve los perfiles que se van a listar, en orden. El contexto incluye los estados de los controles, la cuenta de la pestaña activa, las sesiones abiertas y los nombres de perfil que se pueden abrir ahora.

Cada llamada tiene un límite de 500 ms. Si una función lanza un error, devuelve un valor no válido o tarda demasiado, el popup recurre a su lista predeterminada en esa apertura.

```js
function controls(context) {
  return [
    { kind: "toggle", id: "showArchive", label: "Show archived profiles" },
  ];
}

function visibleProfiles(profiles, context) {
  return profiles
    .filter((p) => context.controls.showArchive || !p.tags.includes("archive"))
    .map((p) => p.name);
}

const pipeline = [
  arw.tag("archive", /^legacy-/),
];
```

Después, el popup sigue aplicando la búsqueda, los botones de etiqueta, las etiquetas que solo se listan al buscar y el ámbito de cuenta de la página activa.

## La configuración efectiva {#effective-configuration}

**Configuración efectiva** en la página de configuración muestra cada perfil que realmente se usa, después de todas las fuentes y del script: cuenta, rol, color, etiquetas, origen, con qué frecuencia lo has usado y si se puede abrir ahora. Un perfil que no aparece ahí no se usa en ningún sitio.

En el campo sobre la tabla puedes buscar por nombre o cuenta. Los botones de etiqueta filtran como en la ventana emergente: solo quedan los perfiles que tienen todas las etiquetas pulsadas.

La configuración efectiva
