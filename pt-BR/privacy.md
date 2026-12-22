# Política de privacidade

O Session Workspace for AWS não se conecta a nenhum servidor do autor, não coleta dados para o autor e não envia dados a serviços de análise ou publicidade. Ele não executa código remoto: todo script que ele executa vem embutido na extensão, foi escrito por você na página de configurações ou foi proposto por um agente de IA que você executa e adotado ali. Os scripts rodam em uma página isolada (sandbox) que não consegue se conectar a lugar nenhum.

## O que ele trata

Tudo isso é usado apenas para oferecer os recursos da extensão.

- Para trocar de função, listar sessões e fazer login, a extensão usa as sessões do AWS Console e do portal de acesso que já existem no navegador. Ela não lê cookies. Com o método OIDC, mantém um token de acesso que dura cerca de uma hora, apenas na memória da sessão. Não guarda credenciais de função nem segredos de longa duração.
- Os content scripts da extensão leem a conta, a função e a lista de sessões exibidas nas páginas do AWS Console e de login. A permissão `tabs` é usada para encontrar guias do AWS Console e abrir sessões nelas.
- Perfis, providers, o script, as tags e as configurações ficam armazenados pelo Chrome neste dispositivo. Se você ativar a sincronização, somente o arquivo de configuração e o script são guardados no Chrome Sync, que pertence à sua conta do Google. O estado de login, as sessões e os diagnósticos nunca são sincronizados.
- Os dados vão apenas para a AWS, para o bucket do S3 ou para o serviço local que você configurar e para 127.0.0.1 na sua máquina. Os hosts exatos estão listados no [README](https://github.com/yacchi/session-workspace#network-access-and-permissions).
- Os dados só chegam a um serviço de IA quando você usa **Copiar mensagem** e cola você mesmo, ou executa **Perguntar a um agente de AI** com um agente que você escolhe. Veja [o que é enviado](https://yacchi.github.io/session-workspace/pt-BR/ai.html#what-is-sent).

O uso e a transferência de informações recebidas de APIs do Chrome seguem a [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/), incluindo os requisitos de Uso Limitado. Nenhum dado é vendido, usado para publicidade ou avaliação de crédito, nem lido por pessoas.

## Relatos de problemas {#problem-reports}

A extensão nunca envia relatórios sozinha. Quando você envia um em [Informar um problema](https://yacchi.github.io/session-workspace/pt-BR/report.html), o que você escreveu, o relatório de estado (se colado), seu e-mail (se informado) e a hora do recebimento são armazenados na AWS, na região de Tóquio. Relatórios com nomes reais são recusados. Só o autor recebe e usa apenas para investigar o problema e responder a você. Um serviço de IA pode ser usado na investigação, mas seu e-mail não é repassado a ele. O relato é excluído automaticamente após 90 dias; a exclusão pode levar mais alguns dias para terminar. O e-mail de aviso ao autor contém apenas o número de recebimento, um resumo sem nomes (versão, códigos de erro e se você quer resposta) e um link que deixa de funcionar após 90 dias; esse e-mail pode ser mantido por mais tempo. Para excluir antes, informe o número de recebimento.

## Excluindo seus dados

Desinstale a extensão. Para remover também os dados que você sincronizou, limpe os dados do Chrome sync na sua conta do Google.

## Contato

Em caso de dúvidas, use as [GitHub Issues](https://github.com/yacchi/session-workspace/issues). Relate problemas de segurança pelo [relatório privado de vulnerabilidades](https://github.com/yacchi/session-workspace/security/advisories/new).
