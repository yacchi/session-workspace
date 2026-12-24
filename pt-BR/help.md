# Solução de problemas e perguntas frequentes

Encontre seu problema em Solução de problemas, ou sua pergunta em Perguntas frequentes. Cada item indica primeiro o que você pode tentar e leva à página com os detalhes.

## Solução de problemas {#troubleshooting}

### O pop-up ou a página de configurações continua carregando {#stays-on-loading}

O processo em segundo plano da extensão parou de responder. Desative a extensão e ative-a de novo. Suas configurações são mantidas.

**A partir da versão 0.3.4,** o pop-up e a página de configurações mostram nesse caso o botão **Reiniciar a extensão**. Clique nele primeiro e abra a página de novo. Se o botão não aparecer ou não resolver, siga estas etapas.

1. Abra `chrome://extensions`.
2. Desative **Session Workspace for AWS** e ative-a de novo.
3. Abra novamente o pop-up ou a página de configurações. A partir da versão 0.3.2, a própria página informa quando isso acontece (“O processo em segundo plano da extensão não está respondendo”).

Não remova a extensão, porque isso apaga suas configurações. Talvez seja necessário fazer login na AWS de novo. Se a página continuar sem carregar, reinicie o Chrome. Depois, informe o problema como descrito em [Como informar um problema](https://yacchi.github.io/session-workspace/pt-BR/help.html#report-problem).

### Uma função não abre {#role-does-not-open}

Uma causa é a multissessão estar desativada no AWS Console. Nesse caso, o pop-up mostra "A multissessão está desativada neste AWS Console. Ative-a para alternar funções."

1. No AWS Console, abra o menu da conta no canto superior direito e ative o suporte à multissessão. Ativá-lo não encerra nenhuma sessão.
2. Clique na função no pop-up novamente.

Se aparecer outra mensagem, ela indica o que verificar. "A sessão de onde você alterna não está aberta" significa que você precisa abrir a guia da sessão de onde a alternância parte. "A AWS informa que a sessão de onde você alterna não pode assumir esta função" significa que o `source_profile` do perfil não pode assumir essa função. Veja [Primeiros passos](https://yacchi.github.io/session-workspace/pt-BR/getting-started.html#multi-session).

### A sessão expirou {#session-expired}

Quando uma sessão expira, a página mostra o botão **Retomar esta função**. A extensão não renova as sessões sozinha.

1. Clique em **Retomar esta função** na página expirada, ou clique no perfil no pop-up.
2. Se abrir uma janela de login do IAM Identity Center, aprove-a ali. A função é então retomada.

Se o botão não aparecer, essa opção pode estar desativada. Veja [Alterações no AWS Console](https://yacchi.github.io/session-workspace/pt-BR/settings.html#console).

### Uma função está faltando na lista ou desatualizada {#roles-missing}

Verifique estes pontos nesta ordem.

1. **Filtro por tag.** O pop-up mostra apenas os perfis da tag pressionada. Pressione a mesma tag de novo para remover o filtro. Uma tag configurada como **Listar somente ao pesquisar** mantém os perfis dela ocultos até você pesquisar ou escolher a tag.
2. **Buscar de novo.** Na página de configurações, em **Providers**, clique em **Atualizar tudo**, ou em **Buscar / atualizar** em um provider. A lista também é buscada de novo ao abrir o pop-up ou a página de configurações, se o tempo definido em [Quando os providers são buscados novamente](https://yacchi.github.io/session-workspace/pt-BR/settings.html#cache) já tiver passado.
3. **Erro do provider.** Se o pop-up mostrar "Falha ao buscar as configurações", ou se **Última busca** indicar uma falha, abra **Diagnóstico** na página de configurações. Ali está o motivo da falha.

Para as regras de tags, veja [Moldando a lista](https://yacchi.github.io/session-workspace/pt-BR/customize.html#tag-rules).

### A busca no IAM Identity Center ou no S3 falha {#fetch-fails}

Abra a seção **Diagnóstico** na página de configurações e leia-a. Ela mostra cada solicitação e o motivo pelo qual uma configuração buscada foi recusada.

1. Com **Sessão do portal**, a URL inicial precisa estar no formato `https://ssoins-….portal.<region>.app.aws`. Uma URL inicial `awsapps.com` exige **OIDC**.
2. Para um objeto do S3, **Região do bucket** precisa ser a região onde está o bucket.
3. Para um objeto do S3, os padrões do conjunto de permissões são testados da esquerda para a direita. Usa-se o primeiro que corresponder a exatamente um dos conjuntos de permissões atribuídos a você. Um padrão sem correspondência é ignorado. A busca falha se um padrão corresponder a vários conjuntos de permissões, ou se nenhum padrão corresponder a nenhum conjunto.

Para os detalhes de cada configuração, veja [Providers: IAM Identity Center](https://yacchi.github.io/session-workspace/pt-BR/providers.html#identity-center).

### As configurações não sincronizam, ou o salvamento para {#settings-not-synced}

- **O salvamento para e pede para atualizar a extensão.** Outro dispositivo gravou as configurações sincronizadas com uma versão mais nova da extensão. Atualize a extensão neste dispositivo. Depois disso, a sincronização continua.
- **Alguns itens não sincronizam.** O Chrome sync tem um limite de 96 KB, compartilhado pelo arquivo de configuração e pelo script. Em **Uso da sincronização**, na página de configurações, você vê quanto está usado. O que não couber fica somente neste navegador.
- **Nada sincroniza.** A sincronização só funciona quando você escolhe **Chrome sync** em **Sincronização da configuração**. Veja [Sincronização das configurações](https://yacchi.github.io/session-workspace/pt-BR/settings.html#sync).

### O limite de sessões abertas foi atingido {#session-limit}

A AWS permite cinco sessões ao mesmo tempo, contando a que você usou para fazer login. O pop-up também informa: "A AWS permite cinco sessões ao mesmo tempo".

1. No AWS Console, saia de uma das sessões.
2. Alterne para a função de novo.

### Um link mostra o seletor de sessões {#session-chooser}

Quando um link do Console não indica para qual conta ele é, a AWS mostra o seletor de sessões. Com só uma sessão aberta, a AWS normalmente pula essa etapa e abre o link nessa sessão, mesmo que ele fosse para outra conta. **Esta extensão mostra o seletor também nesse caso**, para que você não trabalhe na conta errada.

- **Para usar uma sessão da lista**, escolha-a. A página desejada é aberta.
- **Para usar outra função**, clique em **Escolher uma função** na página e escolha-a no popup.

Sem nenhuma sessão aberta, a página de login da AWS aparece como de costume. Um link que indica a conta abre sem perguntar se você tem uma sessão dessa conta.

Para voltar ao comportamento original da AWS, desative **Mostrar o seletor de sessões para links sem conta, mesmo com apenas uma sessão** na página de configurações ([lista de mudanças](https://yacchi.github.io/session-workspace/pt-BR/settings.html#console)).

### Como informar um problema {#report-problem}

1. Abra [Informar um problema](https://yacchi.github.io/session-workspace/pt-BR/report.html) e escreva o que aconteceu. Não é preciso fazer login nem ter conta no GitHub.
2. Se a página de configurações abrir, vá para **Diagnóstico**. Em **Compartilhe o estado desta extensão**, clique em **Copiar** e cole o texto na página do relato.
3. Clique em **Enviar** e anote o número de recebimento. Se também abrir uma issue pública no [GitHub](https://github.com/yacchi/session-workspace/issues), escreva esse número em vez de anexar o relatório.

O que você envia não é publicado. Só o autor recebe, usa apenas para investigar o problema, e tudo é excluído automaticamente após 90 dias. No relatório, os nomes de perfis, contas, funções e usuários são trocados por nomes fictícios como `profile-1`. Ele não contém credenciais nem tokens. **Até a versão 0.3.2, o relatório contém os nomes reais.** A página não o aceita: envie apenas a descrição do problema e não cole esse texto em uma issue pública. Saiba mais em [Privacidade](https://yacchi.github.io/session-workspace/pt-BR/privacy.html#problem-reports).

## Perguntas frequentes {#faq}

### Qual é a diferença do AESR, e posso migrar? {#aesr}

O Session Workspace lê sua configuração do AESR exatamente como está, com as mesmas chaves, então você pode colá-la diretamente. A principal diferença é que cada função abre na sua própria sessão do AWS Console, pelo login de multissessão da AWS. Enquanto testa, as duas extensões podem ficar instaladas ao mesmo tempo. Veja [Migrando do AESR](https://yacchi.github.io/session-workspace/pt-BR/aesr.html).

### Posso usar meu `~/.aws/config` como está? {#aws-config}

Sim. Cole-o em **Arquivo de configuração** na página de configurações e clique em **Ativar configuração**. Perfis de login único abrem quando você conecta um provider do IAM Identity Center. Não cole `~/.aws/credentials`, porque a extensão não usa chaves de acesso. Veja [Primeiros passos](https://yacchi.github.io/session-workspace/pt-BR/getting-started.html).

### Posso abrir várias funções na mesma conta? {#same-account-roles}

Sim. Uma função da mesma conta abre ao lado da que você está usando, ou no lugar dela. O pop-up pergunta qual, a não ser que você tenha escolhido um padrão na página de configurações. Veja [Funções na mesma conta](https://yacchi.github.io/session-workspace/pt-BR/settings.html#same-account).

### A extensão armazena credenciais, e para onde vão meus dados? {#data}

Ela não guarda credenciais de funções nem nenhum segredo de longa duração. O método OIDC mantém um token de acesso válido por cerca de uma hora, somente na memória da sessão. Perfis e configurações são armazenados pelo Chrome neste dispositivo. Se você escolher **Chrome sync** em **Sincronização da configuração**, o arquivo de configuração e o script também são armazenados no Chrome sync, na sua conta do Google. Os dados são enviados somente para a AWS, para o bucket do S3 ou o serviço local que você configurar, e para `127.0.0.1` na sua máquina. Os dados só chegam a um serviço de IA quando você usa **Copiar mensagem** e cola você mesmo, ou executa **Perguntar a um agente de IA** com um agente que você escolhe. Veja [Privacidade](https://yacchi.github.io/session-workspace/pt-BR/privacy.html).

### Quais permissões ela pede, e por quê? {#permissions}

As permissões e os hosts usados por cada uma estão listados no [README](https://github.com/yacchi/session-workspace#network-access-and-permissions). A extensão pede ao Chrome acesso ao host de um provider somente quando você salva ou conecta esse provider.

### Funciona no Edge, no Brave ou no Firefox? {#browsers}

A extensão é publicada para o Chrome 127 ou posterior. Este site não afirma que ela funciona em outros navegadores, então use o Chrome.

### Ela renova as sessões automaticamente? {#renew}

Não. A renovação automática foi removida na versão 0.3.0. A extensão nunca abre uma nova sessão da AWS que você não pediu. Quando uma sessão expira, clique em **Retomar esta função**. Veja [Alterações no AWS Console](https://yacchi.github.io/session-workspace/pt-BR/settings.html#console).

### Posso compartilhar as configurações com minha equipe? {#team}

Sim, de duas formas. Sua equipe pode ler um arquivo INI do S3 por meio de um provider do IAM Identity Center; veja [O que colocar no S3 ou no serviço local](https://yacchi.github.io/session-workspace/pt-BR/providers.html#what-to-publish). Um administrador também pode publicar uma configuração para a organização, em que algumas opções ficam fixas e os membros não podem alterá-las. Veja [Para administradores](https://yacchi.github.io/session-workspace/pt-BR/admin.html).

### É gratuita, e o código é aberto? {#free}

Sim, é gratuita, e o código-fonte é aberto sob a licença MIT. O código está no [GitHub](https://github.com/yacchi/session-workspace).

### Como mudo para outro computador ou faço backup das configurações? {#backup}

Escolha **Chrome sync** em **Sincronização da configuração** na página de configurações. Assim, o arquivo de configuração e o script chegam aos seus outros dispositivos. Sem sincronização, copie o texto de **Arquivo de configuração** e de **Script** para arquivos que você guarda. Veja [Sincronização das configurações](https://yacchi.github.io/session-workspace/pt-BR/settings.html#sync).

### Configuração recomendada por situação {#recommended-setup}

Encontre sua situação na tabela. O link leva à página com os passos.

| Situação | O que usar | Detalhes |
| --- | --- | --- |
| Você está migrando do AESR | Colar a configuração do AESR como está | [Migrando do AESR](https://yacchi.github.io/session-workspace/pt-BR/aesr.html) |
| Você tem um `~/.aws/config` | Colá-lo em **Arquivo de configuração** | [Primeiros passos](https://yacchi.github.io/session-workspace/pt-BR/getting-started.html) |
| Sua empresa usa o IAM Identity Center | Um provider do IAM Identity Center | [Providers: IAM Identity Center](https://yacchi.github.io/session-workspace/pt-BR/providers.html#identity-center) |
| Sua equipe compartilha uma configuração pelo S3 | Um arquivo INI no S3, lido por um provider do IAM Identity Center | [O que colocar no S3 ou no serviço local](https://yacchi.github.io/session-workspace/pt-BR/providers.html#what-to-publish) |
| Um administrador distribui para a organização inteira | `organization.json` no S3, entregue por código de configuração, política do Chrome ou arquivo de configuração | [Para administradores](https://yacchi.github.io/session-workspace/pt-BR/admin.html) |
| Sua própria ferramenta gera os perfis | Um serviço local nativo em `127.0.0.1` | [Providers](https://yacchi.github.io/session-workspace/pt-BR/providers.html#native-local-service) |
| Você tem muitas funções para filtrar | Tags e script | [Moldando a lista](https://yacchi.github.io/session-workspace/pt-BR/customize.html) |
