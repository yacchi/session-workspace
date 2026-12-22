# Verificar a versão instalada

## Por quê

A extensão roda no mesmo navegador do seu login da AWS. Quem a audita, seja você, a equipe de segurança da sua organização ou uma IA a quem você pede para revisar o código, precisa saber que o código lido é o código que o Chrome executa. Cada versão publicada na Chrome Web Store tem uma tag `v<versão>` no [repositório do código-fonte](https://github.com/yacchi/session-workspace) e uma [release](https://github.com/yacchi/session-workspace/releases) com os arquivos compilados a partir dessa tag, para que os arquivos instalados possam ser comparados com eles.

## O que isso mostra e o que não mostra

Se tudo coincidir, fica demonstrado que:

- a tag aponta para um único commit do código-fonte;
- um workflow do GitHub Actions desse repositório compilou o zip da release a partir desse commit e assinou uma declaração dizendo isso (a origem da compilação); e
- os arquivos instalados pelo Chrome têm o mesmo conteúdo dessa compilação.

Não fica demonstrado que:

- o código é seguro. Isso se verifica lendo-o ou auditando-o. As bibliotecas que ele usa e as Actions do workflow fazem parte dessa auditoria; as Actions estão fixadas em `.github/workflows/actions.lock`.
- as ferramentas de compilação, o GitHub ou a Chrome Web Store não foram comprometidos. A verificação mostra que as peças concordam entre si.
- uma versão posterior é igual. Verifique cada versão que instalar.

## Passos

### 1. Encontrar a pasta instalada

Abra `chrome://extensions`, ative o **modo do desenvolvedor** e abra os **detalhes** da extensão para ver o ID (`ebjgfmbkkbcpofhpjhhonahibpplednf`) e a versão. O Chrome guarda os arquivos instalados em uma pasta com o nome da versão, dentro do seu perfil (`Default`, se você usa um só):

| Sistema | Pasta |
| --- | --- |
| macOS | `~/Library/Application Support/Google/Chrome/Default/Extensions/<ID>/<versão>_0/` |
| Windows | `%LOCALAPPDATA%\Google\Chrome\User Data\Default\Extensions\<ID>\<versão>_0\` |
| Linux | `~/.config/google-chrome/Default/Extensions/<ID>/<versão>_0/` |

A pasta `_metadata` dentro dela é do próprio Chrome e fica fora da comparação.

### 2. Baixar as listas

Na [página de releases](https://github.com/yacchi/session-workspace/releases), abra a release da sua versão (`v<versão>`) e baixe `FILES.sha256` e `FILES.normalized.sha256` para uma mesma pasta. `FILES.sha256` tem uma linha por arquivo da compilação: seu SHA-256 e seu caminho. `session-workspace-<versão>.zip` é a própria compilação; baixe-o também se quiser conferir a origem.

### 3. Comparar os arquivos

Com o [Node.js](https://nodejs.org/), baixe os dois scripts pequenos que leem as listas (estão no repositório do código-fonte, então você pode lê-los antes) e execute-os na pasta que contém `FILES.sha256`:

```sh
curl -O https://raw.githubusercontent.com/yacchi/session-workspace/main/scripts/file-hashes.mjs
curl -O https://raw.githubusercontent.com/yacchi/session-workspace/main/scripts/verify-installed.mjs
node verify-installed.mjs <pasta da extensão> FILES.sha256
```

O script lista cada arquivo `EQUIVALENT`, `MISMATCH`, `MISSING` ou `EXTRA`, conta-os e só termina com `OK` e código de saída 0 se não houver arquivo diferente, ausente ou extra. A Chrome Web Store recodifica alguns arquivos ao publicá-los: os JSON são reformatados, os ícones PNG são recomprimidos e o `manifest.json` ganha `key` e `update_url`. O script os aceita como `EQUIVALENT` quando o conteúdo é o mesmo, e nada além disso.

Sem o Node.js, no macOS ou Linux, o `shasum` confere a mesma lista. Os arquivos recodificados pela loja aparecem como `FAILED`; todos os outros devem ser `OK`. Ele não aponta arquivos que não estão na lista.

```sh
cd <pasta da extensão>
shasum -a 256 -c /path/to/FILES.sha256
```

A loja recodifica os arquivos JSON (`manifest.json` e `_locales/*/messages.json`) e os PNG de `icons/`.

### 4. Conferir a origem da compilação

Com a [GitHub CLI](https://cli.github.com/), confira o zip com sua declaração de origem:

```sh
gh attestation verify session-workspace-<versão>.zip -R yacchi/session-workspace
```

Isso confirma que o zip foi compilado pelo workflow `release` de `yacchi/session-workspace`. A declaração cobre apenas o zip. Para ligá-la às listas comparadas, descompacte-o em uma pasta vazia e execute `node verify-installed.mjs <essa pasta> FILES.sha256`; deve terminar com `OK`.

A release também traz a declaração de origem como arquivo, `session-workspace-<versão>.zip.intoto.jsonl`. Para verificar com esse arquivo em vez de obter a declaração do GitHub, baixe-o na mesma pasta do zip e execute:

```sh
gh attestation verify session-workspace-<versão>.zip -R yacchi/session-workspace \
  --bundle session-workspace-<versão>.zip.intoto.jsonl
```

### 5. Ou compilar você mesmo

A compilação é reproduzível: o mesmo commit gera os mesmos arquivos. O [README](https://github.com/yacchi/session-workspace#verifying-a-release) traz os comandos para compilar uma tag e comparar `dist/` com `FILES.sha256`.
