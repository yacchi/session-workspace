# Session Workspace for AWS

Uma extensão do Chrome para trocar de função da AWS no AWS Console e manter várias sessões do Console abertas lado a lado.

**Somente para a multissessão do AWS Console.** A extensão abre cada função como uma sessão própria, pelo login multissessão da AWS, então a multissessão precisa estar ativada no AWS Console. Com ela desativada, nenhuma função pode ser trocada e a extensão não tem o que oferecer. Veja [Primeiros passos](https://yacchi.github.io/session-workspace/pt-BR/getting-started.html#multi-session).

[Adicionar ao Chrome](https://chromewebstore.google.com/detail/ebjgfmbkkbcpofhpjhhonahibpplednf) [Primeiros passos](https://yacchi.github.io/session-workspace/pt-BR/getting-started.html)

Pop-up da extensão mostrando as funções da AWS disponíveis

## Visão geral

- Carrega perfis do IAM Identity Center, de um objeto do S3, de um serviço local em `127.0.0.1`, de projetos da AWS com Builder ID ou de uma configuração colada. Você pode colar sem alterações o arquivo de configuração compartilhado da AWS (`~/.aws/config`) ou uma configuração do AESR.
- Abre cada perfil como uma sessão própria do AWS Console, pelo login multissessão da AWS, para você manter produção e desenvolvimento abertos ao mesmo tempo. O cabeçalho do Console recebe a cor do perfil e, com **Agrupar as guias do Console por conta** ativado, as guias de cada conta ficam em um grupo de guias próprio. Produção e desenvolvimento abertos lado a lado, diferenciados pelo grupo de guias e pela cor do cabeçalho
- Abre outra função da mesma conta ao lado da que você está usando, ou no lugar dela. O pop-up pergunta qual você prefere. Abrindo outra função da mesma conta ao lado da atual
- Quando uma sessão expira, a página mostra o botão **Retomar esta função**. Clique nele para trazer a mesma página de volta com uma nova sessão. A extensão não faz nada até você clicar. Retomando uma página expirada pelo botão
- No seletor de sessões da AWS, cada sessão mostra no topo o nome do seu perfil. A AWS lista as sessões apenas por número de conta e função, então o nome mostra qual é qual. Nomes de perfil nos cartões do seletor de sessões da AWS
- Segue automaticamente as cadeias de funções de `source_profile`.
- Usa tags, pesquisa e um script curto para controlar quais perfis aparecem no pop-up, com seus nomes e cores.
- Opcionalmente, deixa um agente de IA escrever sua configuração e seu script. Nada muda até você adotar.

Filtro por tag e pesquisa

## Documentação

- [Primeiros passos](https://yacchi.github.io/session-workspace/pt-BR/getting-started.html): instalar a extensão e abrir sua primeira função
- [Providers](https://yacchi.github.io/session-workspace/pt-BR/providers.html): carregar perfis do IAM Identity Center, do S3, de um serviço local ou de projetos da AWS
- [Moldando a lista](https://yacchi.github.io/session-workspace/pt-BR/customize.html): tags, o script e os controles do pop-up
- [Configurando com um agente de IA](https://yacchi.github.io/session-workspace/pt-BR/ai.html)
- [Solução de problemas e perguntas frequentes](https://yacchi.github.io/session-workspace/pt-BR/help.html): o que fazer quando algo para de funcionar, e perguntas frequentes
- [Migrando do AESR](https://yacchi.github.io/session-workspace/pt-BR/aesr.html)
- [Privacidade](https://yacchi.github.io/session-workspace/pt-BR/privacy.html)

## Privacidade

A extensão não tem servidor próprio e não envia dados ao autor nem a serviços de análise ou publicidade. Ela se conecta apenas à AWS, ao bucket do S3 ou ao serviço local que você configurar e a 127.0.0.1. Credenciais de função e segredos de longa duração não são armazenados. Os detalhes estão na [política de privacidade](https://yacchi.github.io/session-workspace/pt-BR/privacy.html), e o código-fonte está no [GitHub](https://github.com/yacchi/session-workspace).
