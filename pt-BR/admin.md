# Para administradores: configurações da organização

Esta página foi traduzida automaticamente. A versão em inglês prevalece.

Uma organização pode dar a todos os membros a mesma configuração inicial: ajustes, regras de tags, provedores e um script, com alguns itens fixos para que os membros não possam alterá-los. A configuração é um único arquivo JSON, `organization.json`, em um bucket do S3 de uma conta da AWS. Basta dizer aos membros onde encontrá-lo.

## Como funciona

1. **Entrada.** Quatro valores dizem à extensão onde procurar: a URL inicial do IAM Identity Center, a região dele, a conta dona do bucket e os nomes dos conjuntos de permissões usados pelos membros (separados por vírgulas; `*` corresponde a quaisquer caracteres; até 8). Você os distribui como [link de configuração](https://yacchi.github.io/session-workspace/pt-BR/setup-link.html), como política gerenciada do Chrome ou como linhas no arquivo de configuração da AWS.
2. **Bucket.** A extensão lê `organization.json` do bucket `session-workspace-<id da conta>-<região>-an` dessa conta. Ela entra com o conjunto de permissões do próprio membro pelo IAM Identity Center e verifica se a conta é dona do bucket.
3. **Documento.** `organization.json` contém ajustes, regras de tags, provedores e um script. Cada ajuste é `recommended` (os membros podem alterá-lo) ou `fixed` (não podem). O script é a exceção: ele só é executado depois que cada membro o adota no editor de scripts.
4. **Uma confirmação.** Antes de aplicar pela primeira vez um documento lido de um bucket, o membro confirma uma vez. Um documento entregue por política gerenciada do Chrome não precisa de confirmação.

## Gerar os valores

A página [Criar um link de configuração](https://yacchi.github.io/session-workspace/pt-BR/setup-link.html) recebe os quatro valores e produz o link de configuração, o JSON da política gerenciada, as linhas do arquivo de configuração e um esqueleto de `organization.json`. Tudo é calculado no seu navegador.

## 1. Criar o bucket

Crie o bucket no namespace regional da conta, para que o nome fique reservado para a sua conta. Em `us-east-1`, omita `--create-bucket-configuration`. Mantenha o bloqueio de acesso público ativado.

```bash
aws s3api create-bucket \
    --bucket session-workspace-210987654321-ap-northeast-1-an \
    --bucket-namespace account-regional \
    --region ap-northeast-1 \
    --create-bucket-configuration LocationConstraint=ap-northeast-1

aws s3 cp organization.json s3://session-workspace-210987654321-ap-northeast-1-an/organization.json
```

Os membros chegam ao arquivo por um conjunto de permissões. Dê ao conjunto de permissões (ou à sua política em linha) acesso de leitura ao documento e nada mais:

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

Para usar um bucket que você já tem, informe a URL do S3 do arquivo de configurações ao criar o [link de configuração](https://yacchi.github.io/session-workspace/pt-BR/setup-link.html). Permita `s3:GetObject` nesse objeto para os conjuntos de permissões dos membros. A política do navegador e o arquivo de configuração da AWS funcionam apenas com o bucket padrão.

## 2. Escrever o organization.json

Envie o arquivo ao nível superior do bucket com exatamente este nome. Um pequeno exemplo com um ajuste recomendado e um fixo:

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

Ao aplicar as configurações da organização, os Providers da organização também são conectados na mesma ação. Em `awsDeployment` de um Provider, `method` pode ser omitido; nesse caso vale `portal-session`. Escreva `"method": "oidc"` somente para um Provider que usa OIDC. Este é um elemento de `providers` em `organization.json`:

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

Provedores, regras de tags e um script ficam no mesmo arquivo; as páginas [Provedores](https://yacchi.github.io/session-workspace/pt-BR/providers.html) e [Organizar a lista](https://yacchi.github.io/session-workspace/pt-BR/customize.html) os descrevem. Não escreva a chave `policy`: ela é reservada, e se a extensão não conhecer uma chave dentro dela, pede ao membro que atualize.

## 3. Dar a entrada aos membros

Escolha qualquer uma destas opções. Todas levam ao mesmo lugar.

### Link de configuração

Envie o link da página [Criar um link de configuração](https://yacchi.github.io/session-workspace/pt-BR/setup-link.html). Os membros abrem e aprovam. Quem não conseguir abrir pode colar o link na extensão, em **Opções → Organização**. O mesmo link serve para todos.

### Arquivo de configuração da AWS

Adicione uma seção como esta a `~/.aws/config`. Ela não deve ter `sws_s3_url`, `sws_s3_region` nem `sws_s3_profile`. Depois que o membro conecta esse provedor do IAM Identity Center, aparece um botão para aplicar as configurações da organização.

```ini
[sso-session org]
sso_start_url = https://d-1234567890.awsapps.com/start
sso_region = ap-northeast-1
sws_s3_account_id = 210987654321
sws_s3_role_name = SessionWorkspaceReader
```

### Política gerenciada do Chrome

O membro não pode remover uma política gerenciada. A extensão lê a chave de política `organizationLocation` (um objeto com os mesmos quatro valores do link de configuração). Também aceita `organizationDocument`, o próprio documento como texto JSON. O ID da extensão é `ebjgfmbkkbcpofhpjhhonahibpplednf`.

#### Console de administração do Google

Abra **Dispositivos → Chrome → Apps e extensões**, selecione a extensão e cole isto em **Política para extensões**:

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

Grave os valores no caminho de política `3rdparty` da extensão. Serve um arquivo `.reg`, uma preferência de política de grupo ou um script PowerShell do Intune:

```text
Windows Registry Editor Version 5.00

[HKEY_LOCAL_MACHINE\SOFTWARE\Policies\Google\Chrome\3rdparty\extensions\ebjgfmbkkbcpofhpjhhonahibpplednf\policy\organizationLocation]
"sso_start_url"="https://d-1234567890.awsapps.com/start"
"sso_region"="ap-northeast-1"
"sso_account_id"="210987654321"
"sso_role_name"="SessionWorkspaceReader"
```

#### macOS

Distribua um perfil de configuração pelo seu MDM. O tipo de payload é o domínio de preferências gerenciadas da extensão:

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

Troque os identificadores e os UUIDs pelos seus.

## O que os membros veem {#member-view}

Seja qual for a forma da entrada, o membro entra com o IAM Identity Center e a extensão lê o documento. Na primeira vez, ela lista os valores e o membro os aplica com uma confirmação. Os valores **Fixed** depois não podem ser alterados; os **Recommended** podem. Com a entrada em uma política gerenciada, os membros não digitam nada e não podem removê-la. Se o conjunto de permissões do membro não corresponder aos padrões, ou se nenhum documento for encontrado, a seção Organização da página de configurações informa.

O ID da conta, a URL inicial e o conjunto de permissões acima são marcadores de posição.

### Interação com a página de edição {#editor-screens}

A página [Criar as configurações da organização](https://yacchi.github.io/session-workspace/pt-BR/organization.html) pode pedir duas coisas à extensão a partir da versão 0.7.0. Nos dois casos, uma página da extensão é aberta e suas configurações não mudam.

- **Entregar suas configurações.** Mostra primeiro tudo o que seria entregue à página e só entrega quando você clica no botão. O script, o arquivo de configuração que você escreveu, a lista de funções e os dados de login nunca são incluídos. A página usa o que recebe somente no seu navegador, sem enviar nem salvar.
- **Prévia do rascunho.** Mostra como as cores e a exibição das suas próprias funções mudariam com o rascunho. A lista de funções não é entregue à página.
