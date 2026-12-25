# Providers

Um provider é uma fonte de perfis. Adicione um em **Providers** na página de configurações. Todo provider ativado é combinado com a configuração manual e passa pelo [script](https://yacchi.github.io/session-workspace/pt-BR/customize.html) para produzir a configuração efetiva.

| Tipo | Lê | Login |
| --- | --- | --- |
| [IAM Identity Center](https://yacchi.github.io/session-workspace/pt-BR/providers.html#identity-center) | As contas e funções atribuídas a você, um objeto do S3 ou ambos | Usa a sessão do portal de acesso, ou OIDC |
| [Serviço local nativo](https://yacchi.github.io/session-workspace/pt-BR/providers.html#native-local-service) | Um endpoint em 127.0.0.1 | Não |
| [Projetos da AWS (Builder ID)](https://yacchi.github.io/session-workspace/pt-BR/providers.html#aws-projects-builder-id) | Os projetos em que este navegador está conectado | Sem token |

## A lista de Providers

Acima da lista, na página **Providers**, ficam **Atualizar tudo** e **Adicionar provider**. Abaixo da lista, **Configurações dos Providers** reúne duas opções:

- **Detectar portais do IAM Identity Center abertos** (`detect_open_portals`): quando um portal do IAM Identity Center ainda não configurado está aberto em uma aba, um selo no ícone da barra de ferramentas e uma linha no popup oferecem adicioná-lo como Provider. **Adicionar** pede o nome da sso-session e depois salva e conecta em uma só etapa. **Não adicionar** fecha a oferta para esse portal.
- **Minutos até buscar a lista novamente** (`provider_cache_max_age_minutes`): veja [Quando os Providers são buscados de novo](https://yacchi.github.io/session-workspace/pt-BR/settings.html#cache).

A lista de Providers

Para saber o que colocar em um objeto do S3 ou atrás de um serviço local, veja [O que colocar no S3 ou no serviço local](https://yacchi.github.io/session-workspace/pt-BR/providers.html#what-to-publish).

A extensão só pede um host ao Chrome quando você salva ou conecta um provider que precisa dele. Os hosts e para que cada um serve estão listados no [README](https://github.com/yacchi/session-workspace#network-access-and-permissions).

## IAM Identity Center {#identity-center}

### Configuração

Adicionar um provider do IAM Identity Center

Escolha **IAM Identity Center** como **Tipo** e preencha:

- **Nome**: o nome mostrado na lista. Renomear um provider mantém a autorização e os dados já buscados.
- **sso-session**: uma das seções `[sso-session …]` da configuração manual. Ela fornece a URL de início (`sso_start_url`) e a região (`sso_region`). Para alterá-las, mude a configuração manual.
- **Método de conexão**: **Sessão do portal** (o padrão) ou **OIDC**. Veja abaixo.
- **Fontes de dados**: **API do Identity Center (contas e funções)**, **Objeto S3**, ou ambos. Com ambos, o script recebe duas fontes deste provider.
- **URI do S3**: apenas com **Objeto S3**. `s3://<bucket>/<key>` ou `https://<bucket>.s3.<region>.amazonaws.com/<key>`.
- **Região do bucket**: apenas com **Objeto S3**. Se você salvar com a região errada, a extensão informa onde está o bucket e não salva.
- **ID da conta** e **Conjunto de permissões**: somente com **Objeto do S3**. A conta e o conjunto de permissões do papel que lê o objeto. O conjunto de permissões pode ser um padrão (veja [Padrões de conjuntos de permissões](https://yacchi.github.io/session-workspace/pt-BR/providers.html#permission-set-patterns)).

Nos detalhes do provider, a URL de início é um link para o portal de acesso da AWS.

### URL do S3 {#s3-url}

Escreva a **URL do S3** como `s3://<bucket>/<chave>` ou `https://<bucket>.s3.<região>.amazonaws.com/<chave>`. Ao salvar, o Chrome pede apenas acesso ao host desse bucket. A região padrão é o `sso_region` da sso-session; se a URL contiver uma região, ela é usada.

A chave pode conter variáveis que são substituídas pelos valores do usuário conectado. A substituição ocorre a cada busca.

| Variável | Substituída por |
| --- | --- |
| `{sso_user_name}` | O nome de usuário do IAM Identity Center |
| `{sso_email}` | O e-mail do usuário |
| `{sso_attr:<chave>}` | O valor de um atributo do usuário no IAM Identity Center |

Exemplo: `users/{sso_user_name}/roles.ini`. Não há outras variáveis. Se um valor estiver vazio ou contiver `/`, `{`, `}`, `*` ou `?`, o objeto não é buscado.

### Padrões de conjuntos de permissões {#permission-set-patterns}

O objeto do S3 é lido com o papel de um conjunto de permissões da conta indicada (`sws_s3_account_id` e `sws_s3_role_name` na sso-session). O conjunto de permissões é escrito como um padrão.

- `*` corresponde a quaisquer caracteres.
- Separe os padrões por vírgulas; são permitidos até 8.
- Os padrões são testados da esquerda para a direita. Usa-se o primeiro que corresponde a exatamente um dos conjuntos de permissões atribuídos a você. Um padrão sem correspondência é ignorado.
- Se um padrão corresponder a vários conjuntos de permissões, ele é ambíguo e o objeto do S3 não é buscado. Restrinja o padrão.
- Se nenhum padrão corresponder, nada é buscado também. A tela lista os conjuntos de permissões atribuídos a você.

### Uma URL do S3 para cada conjunto de permissões {#s3-url-per-permission-set}

Para ler objetos diferentes com o conjunto de permissões próprio e com o de um grupo, ative **Usar uma URL do S3 para cada conjunto de permissões** no editor do Provider e preencha uma linha por conjunto de permissões. No arquivo de configuração, escreva as URLs em `sws_s3_url`, separadas por vírgulas e na mesma ordem dos padrões de `sws_s3_role_name`.

```ini
sws_s3_role_name = User*, GroupDev
sws_s3_url = s3://example-bucket/users/{sso_user_name}/roles.ini, s3://example-bucket/groups/dev/roles.ini
```

- Só é lida a URL associada ao padrão usado. Se ela não puder ser lida, a busca falha; nenhuma outra URL é tentada.
- Escreva uma única URL ou tantas quantos forem os padrões. Todas devem usar o mesmo bucket e a mesma região.
- Isso escolhe o que é lido; não restringe o acesso. Limite quem pode ler cada objeto com as políticas dos conjuntos de permissões ou com a política do bucket.
- Atualize a extensão para a versão 0.4.1 ou posterior em todos os navegadores antes de usar várias URLs. As versões anteriores não leem um Provider assim e rejeitam por inteiro um `organization.json` que o contenha.

### Chaves do arquivo de configuração {#ini-keys}

Em uma seção `[sso-session …]` da configuração manual, estas chaves descrevem o Provider. Uma seção colada que tenha alguma delas aparece na lista de **Providers**, aguardando a conexão.

```ini
[sso-session corp]
sso_start_url = https://ssoins-example000000000.portal.us-east-1.app.aws
sso_region = us-east-1
sws_sources = s3
sws_s3_account_id = 111122223333
sws_s3_role_name = User*, GroupDev
sws_s3_url = s3://example-bucket/users/{sso_user_name}/roles.ini, s3://example-bucket/groups/dev/roles.ini
```

| Chave | Significado |
| --- | --- |
| `sws_sources` | O que é lido: `identity-center`, `s3` ou ambos separados por vírgula. Se omitida, ambos são lidos quando há uma URL do S3; caso contrário, só `identity-center` |
| `sws_s3_url` | A URL do S3, ou uma para cada padrão de conjunto de permissões |
| `sws_s3_region` | A região do bucket. Só é necessária se for diferente de `sso_region` e não constar na URL |
| `sws_s3_account_id` | A conta da função que lê o objeto |
| `sws_s3_role_name` | Os padrões de conjuntos de permissões, separados por vírgulas |
| `sws_tags` | Tags para todos os perfis deste Provider |

### Sessão do portal (padrão) {#portal-session}

A extensão usa a sessão do portal de acesso da AWS que já existe no navegador. Não registra um cliente OIDC nem armazena tokens ou credenciais. As credenciais de função são buscadas de novo a cada uso.

- A URL de início deve estar no formato app.aws: `https://ssoins-….portal.<region>.app.aws`. Você a encontra em `sso_start_url` no `~/.aws/config` ou no console do IAM Identity Center. Se a URL de início for `awsapps.com`, use OIDC.
- **Connect** pede uma vez a permissão para o host do portal.
- Quando uma ação que você inicia (**Connect**, clicar em uma função ou **Fetch**) não encontra sessão do portal, o portal de acesso abre em uma janela pequena. Depois que você faz login, a janela fecha sozinha e a operação continua.
- As atualizações automáticas por temporizador nunca abrem essa janela.
- A página de configurações mostra quanto tempo resta da sessão do portal, e o pop-up avisa quando ela está perto de expirar.
- Se a API do próprio portal deixar de responder como esperado, a página de configurações oferece uma troca temporária para OIDC. A troca, em qualquer direção, é sempre decisão sua.

Com um provedor de identidade (IdP) SAML externo, o portal app.aws envia ao IdP a ACS URL `https://<region>.sso.signin.aws/platform/saml/acs/…`. Se o aplicativo SAML do IdP tiver apenas `https://<region>.signin.aws.amazon.com/platform/saml/acs/…`, a AWS rejeita o login depois que o IdP autentica você. Adicione a ACS URL no IdP ou use uma URL de início `awsapps.com` com OIDC.

### OIDC {#oidc}

1. Clique em **Connect** na página de configurações. Na primeira vez, o Chrome pede os hosts do S3 e do IAM Identity Center e `http://127.0.0.1/*`, que recebe o redirecionamento do login. Aceite.
2. O login da AWS abre em uma janela pequena. Faça login e permita o acesso, ou feche a janela para cancelar.
3. A página de configurações mostra o resultado. Clique em **Fetch**.

A extensão guarda apenas o registro do cliente e um token de acesso que dura cerca de uma hora, ambos na memória da sessão. Nunca guarda um refresh token. Quando o token expira, a próxima ação que você iniciar abre a janela de aprovação. Se o seu login no IAM Identity Center ou no IdP ainda estiver ativo, a janela fecha sozinha e a ação continua. As atualizações por temporizador nunca abrem essa janela.

### Solução de problemas

**Diagnósticos** na página de configurações mostra o endpoint, o status e o tempo de cada requisição, além do motivo de uma configuração buscada ter sido rejeitada. Para testar a cadeia fora da extensão, use `scripts/probe-identity-center.ts` no [código-fonte](https://github.com/yacchi/session-workspace).

## Serviço local nativo {#native-local-service}

Adicionar um provider de serviço local nativo

Use quando suas próprias ferramentas (por exemplo, `aws sso login` e um pequeno serviço local) cuidam da configuração.

1. Em **Providers**, escolha **Serviço local nativo** e informe a URL dele.
2. Clique em **Salvar e conectar**, depois em **Connect** (o Chrome pede `http://127.0.0.1/*`) e, por fim, em **Fetch**.

O endpoint deve ser:

- exatamente `http://127.0.0.1:<port>/<path>`, apenas `GET`, sem redirecionamentos
- `200` com a configuração, ou `304` quando nada mudou
- UTF-8, com Content-Type `text/plain`, `text/ini`, `text/x-ini`, `application/x-ini` ou `application/json`
- opcionalmente com um cabeçalho de revisão `x-arw-revision: <token>`

Ele pode devolver um INI pronto ou qualquer dado que o seu script transforme em perfis.

## O que colocar no S3 ou no serviço local {#what-to-publish}

### O mesmo INI de `~/.aws/config`

O mais simples é publicar um INI no formato do arquivo de configuração compartilhado da AWS (`~/.aws/config`), o mesmo que você pode colar na configuração manual. Não precisa de script.

```ini
[profile prod-readonly]
role_arn = arn:aws:iam::111122223333:role/ReadOnly
source_profile = corp-identity
color = d13212
sws_tags = prod
```

Um perfil pode indicar um `source_profile` definido em outra fonte, como a configuração manual, porque todas as fontes passam juntas pelo script.

- UTF-8, até 4 MiB.
- No S3, o Content-Type do objeto pode ser `text/plain`, `text/ini`, `text/x-ini`, `application/x-ini`, `application/json` ou `application/octet-stream` / `binary/octet-stream` (o que o S3 define quando você envia sem tipo). Por exemplo: `aws s3 cp aws-config.ini s3://example-bucket/aws-config.ini`.
- Um serviço local deve responder com `text/plain`, `text/ini`, `text/x-ini`, `application/x-ini` ou `application/json`. `application/octet-stream` não é aceito nele.

### Qualquer outro formato, lido pelo seu script

O que a extensão não conseguir ler como INI vai para o seu [script](https://yacchi.github.io/session-workspace/pt-BR/customize.html#the-script): declare `parseSource(source)` e devolva os perfis. `source.text` traz o conteúdo, e `source.kind` e `source.identity` indicam a origem (`s3` com seu bucket e chave, ou `loopback` com seu endpoint).

Para um JSON como este:

```json
{ "roles": [
  { "name": "prod-admin", "arn": "arn:aws:iam::111122223333:role/Administrator" }
] }
```

adicione isto ao script:

```js
function parseSource(source) {
  if (source.kind !== "s3" || source.identity.key !== "roles.json") return null;
  return JSON.parse(source.text).roles.map((role) => ({
    name: role.name,
    values: { role_arn: role.arn, source_profile: "corp-identity" },
  }));
}
```

Devolva `null` para tudo o que não for seu. Clique em **Testar sem salvar** para conferir o resultado antes de salvar.

### Um serviço local mínimo

Serve qualquer programa que entregue o arquivo por HTTP em 127.0.0.1. Por exemplo, com Python:

```sh
mkdir -p ~/aws-profiles && cp aws-config.ini ~/aws-profiles/config.txt
python3 -m http.server 8080 --bind 127.0.0.1 --directory ~/aws-profiles
```

Depois use `http://127.0.0.1:8080/config.txt` como URL. Use a extensão `.txt`: o Python serve `.txt` como `text/plain`, mas `.ini` como `application/octet-stream`, que um serviço local não aceita.

## Projetos da AWS (Builder ID) {#aws-projects-builder-id}

Adicionar um provider de projetos da AWS

Transforma os projetos do seu login com Builder ID em perfis, sem que você escreva um INI.

1. Em **Providers**, escolha **Projetos AWS (Builder ID)**.
2. Clique em **Salvar e conectar**. Os projetos são buscados uma vez logo em seguida.

- Ele não guarda token. Lê `https://signin.aws.amazon.com/sessions/v1/connected-accounts` com o login da AWS que já existe no navegador.
- Cada projeto vira um perfil com `aws_account_id`, `role_name`, `aws_account_name` e `sws_source = projects`. Outros perfis podem se encadear a um deles com `source_profile`.
- Quando você não está conectado, o provider mostra um link **Fazer login** para `https://settings.aws.com/projects`, e a linha de status do pop-up indica que você está desconectado. Os últimos projetos buscados permanecem até a próxima busca bem-sucedida.
