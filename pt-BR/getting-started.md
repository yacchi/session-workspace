# Primeiros passos

## 1. Instale

Adicione a extensão pela [Chrome Web Store](https://chromewebstore.google.com/detail/ebjgfmbkkbcpofhpjhhonahibpplednf). Ela exige o Chrome 127 ou posterior.

Para compilar por conta própria, veja o [código-fonte](https://github.com/yacchi/session-workspace): rode `pnpm install` e `pnpm build`, depois carregue `dist/` em `chrome://extensions` com **Modo do desenvolvedor** ativado.

## 2. Ative a multissessão {#multi-session}

A extensão só funciona com a multissessão do AWS Console. Entre no AWS Console, abra o menu da conta no canto superior direito e ative a multissessão. Isso não desconecta ninguém. A partir daí, o Console mantém até cinco sessões no mesmo navegador.

Se a multissessão estiver desativada, o pop-up avisa e nenhuma função é trocada.

## 3. Adicione seus primeiros perfis

O jeito mais rápido é colar a configuração que você já tem:

1. Abra a página de configurações: clique com o botão direito no ícone da extensão e escolha **Opções**, ou clique no ícone de engrenagem no pop-up.
2. Abra **Arquivo de configuração**, cole a configuração e clique em **Ativar configuração**.

```ini
[profile base]
aws_account_id = 111122223333

[profile dev-admin]
role_arn = arn:aws:iam::444455556666:role/Administrator
source_profile = base
color = 1d8102
sws_tags = dev
```

Você pode colar o arquivo de configuração compartilhado da AWS (`~/.aws/config`) sem alterações. A extensão lê as seções `[profile …]` com `role_arn` e `source_profile`, os perfis de login único da AWS CLI com `[sso-session …]`, `sso_account_id` e `sso_role_name`, e os perfis escritos por `aws login`. Os perfis de login único abrem assim que você conecta um [provider do IAM Identity Center](https://yacchi.github.io/session-workspace/pt-BR/providers.html#iam-identity-center). Uma configuração do AESR também funciona sem alterações. A extensão não usa chaves de acesso, então não cole o arquivo `~/.aws/credentials`.

Para ler perfis do IAM Identity Center, do S3 ou de outra fonte, adicione um [provider](https://yacchi.github.io/session-workspace/pt-BR/providers.html).

## 4. Abra uma função

Abra o pop-up pela barra de ferramentas e clique em um perfil. Ele abre como uma sessão do AWS Console em uma guia própria. Pesquise por perfil, função ou conta. A ordem pode ser por nome, por frequência de uso ou por `sws_priority`.

O pop-up

## A página de configurações

| Seção | O que contém |
| --- | --- |
| Geral | Tema, idioma, opções do Console e os hosts concedidos à extensão |
| Providers | De onde os perfis são buscados |
| Arquivo de configuração | A configuração que você cola ou escreve (`~/.aws/config` ou formato AESR) |
| Tags | Regras para as tags dos seus perfis |
| Script | O JavaScript que transforma todas as fontes em perfis e molda o pop-up |
| Configuração efetiva | Todos os perfis realmente em uso, depois de todas as fontes e do script |
| Configurar com IA | Configuração com um agente de IA |
| Sincronização da configuração | Se as configurações ficam neste dispositivo ou vão para a sincronização do Chrome |
| Organização | Configurações distribuídas pela sua organização (só aparece quando há alguma) |
| Diagnóstico | Detalhes de quando uma busca ou um login falha, e a lista de sessões abertas |

A configuração efetiva
