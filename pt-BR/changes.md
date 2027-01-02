# Alterações

## 0.7.0 (2027-01-02)

- **Agora você pode escrever uma condição que aplica uma tag, em Tags na página de configurações.** Por exemplo, `` Account(`*prod*`) `` aplica a tag às funções das contas cujo nome contém prod. Não é preciso um script. Veja [Como escrever uma condição](https://yacchi.github.io/session-workspace/pt-BR/customize.html#tag-conditions).
- As configurações da organização podem distribuir tags com as mesmas condições. Os membros não precisam adotar um script.
- As tags `admin`, `poweruser` e `readonly` agora vêm das condições de suas regras em Tags, e não do script padrão. A atualização adiciona a condição uma única vez às suas regras existentes e mantém as cores e a ordem. Se você editou o script, nada muda. Se você tinha excluído essas regras, as tags não são mais aplicadas; adicione as regras novamente se precisar delas.
- **Agora você pode criar as configurações da sua organização com um formulário neste site.** Você pode começar com suas próprias configurações atuais e ver o resultado sem salvar nada. Suas configurações só vão para a página depois que você as revisa na extensão e confirma a entrega, e a página não as envia nem as salva. Veja [Criar as configurações da organização](https://yacchi.github.io/session-workspace/pt-BR/organization.html).

## 0.6.1 (2026-12-30)

- **Um link de configuração agora abre as configurações da organização na página de configurações, onde você aprova, revisa e aplica.** Antes, abria uma página separada. No início, você vê apenas onde ele se conecta e uma breve explicação. Os conjuntos de permissões e o bucket ficam em “Detalhes”. Os links já distribuídos continuam funcionando.
- Adicionar um portal não apaga mais o texto não salvo no editor do arquivo de configuração.

## 0.6.0 (2026-12-29)

- **Agora basta abrir um link de configuração para começar a usar as configurações da sua organização.** O administrador cria um link e o compartilha. Os membros conferem o destino, aprovam, revisam as configurações e as aplicam. Nada é salvo antes da aprovação. Os códigos de configuração já distribuídos continuam funcionando. Você pode verificar um link antes de enviá-lo, sem salvar nem aplicar nada. As configurações também podem ficar em um bucket que você já tem. Veja [Criar um link de configuração](https://yacchi.github.io/session-workspace/pt-BR/setup-link.html).
- **Agora você pode adicionar um portal do IAM Identity Center aberto clicando apenas em “Adicionar”.** Não é preciso digitar um nome nem preencher detalhes. O nome pode ser alterado depois.
- Se o conjunto de permissões que lê as configurações da sua organização estiver atribuído a você no portal, o pop-up agora oferece essas configurações.
- Se as configurações da sua organização derem um nome ao portal, o Provider adicionado recebe esse nome. Um nome escolhido por você não muda.
- **Quando a multissessão está desativada, o pop-up agora avisa, e “Ativar” a ativa.** As sessões conectadas são mantidas.
- Corrigimos a faixa na página de escolha de sessão da AWS, que piscava e às vezes ficava inutilizável quando havia duas cópias desta extensão instaladas.

## 0.5.0 (2026-12-25)

- **O pedido copiado por “Perguntar a um agente de AI” agora tem poucas linhas em vez de cerca de 500.** Assim você vê o que está entregando. As etapas e o programa-ponte são baixados deste site, e o programa é conferido antes de ser executado. Veja [Configurando com um agente de IA](https://yacchi.github.io/session-workspace/pt-BR/ai.html).
- **Corrigimos “Mais usados” no pop-up, que quase nunca contava os perfis usados.** A contagem se perdia quando o pop-up fechava logo após uma troca. As trocas anteriores não foram registradas, então a contagem começa na primeira troca depois da atualização.
- **Ao abrir um link de troca de função (`https://signin.aws.amazon.com/switchrole?account=…&roleName=…`), o pop-up agora mostra só as funções dessa conta.** A função escolhida abre na mesma aba. Se a função do link não estiver na sua configuração, você pode escolher outra da mesma conta. Se você não estiver conectado à AWS, a AWS remove a conta do link e a lista não é filtrada.
- Corrigimos o pop-up, que recusava todas as funções em uma aba com um link para uma conta que não está na sua configuração.
- **O pop-up agora mostra quando uma nova versão está pronta, com um botão “Atualizar”.** O navegador não aplica uma atualização enquanto a extensão está em uso, então você podia continuar em uma versão antiga sem saber. Você também pode usar **Verificar atualizações**, abaixo do número da versão na página de configurações. Atualizar fecha essa página; salve suas alterações antes.

## 0.4.1 (2026-12-25)

- **Corrigido: era possível indicar vários conjuntos de permissões para ler o S3, mas só uma URL do S3.** Agora cada conjunto de permissões pode ter sua própria URL. Com a mesma configuração, quem tem seu próprio conjunto de permissões lê o seu arquivo e os demais leem o do grupo. Veja [Providers](https://yacchi.github.io/session-workspace/pt-BR/providers.html#s3-url-per-permission-set). Atualize todos os navegadores para a versão 0.4.1 antes de usar várias URLs.

## 0.4.0 (2026-12-25)

- **Um link do Console sem conta agora mostra o seletor de sessões da AWS mesmo com só uma sessão aberta.** A AWS abre esse link nessa sessão sem perguntar, mesmo que ele fosse para outra conta. Para voltar a esse comportamento, desative **Mostrar o seletor de sessões para links sem conta, mesmo com apenas uma sessão** na página de configurações. Veja a [ajuda](https://yacchi.github.io/session-workspace/pt-BR/help.html#session-chooser).
- Um link de login com número da conta (`https://<conta>.signin.aws.amazon.com/console`) não abre mais em uma sessão de outra conta.
- **Escolher uma função** e os nomes de Profile agora também aparecem na nova página de sessões da AWS, “AWS sign-ins”.

## 0.3.4 (2026-12-23)

- **Corrigido o problema em que a extensão podia parar de funcionar em outras guias quando uma guia do AWS Console ficava muito tempo em segundo plano.** Ela ficava esperando a resposta de uma guia que o navegador havia suspendido.
- **Ao clicar em uma função, o lado esquerdo do pop-up mostra “Abrindo …” até ela ser aberta.**
- O aviso exibido quando o processo em segundo plano não responde agora tem o botão **Reiniciar a extensão**. Suas configurações são mantidas. Consulte [Solução de problemas](https://yacchi.github.io/session-workspace/pt-BR/help.html#stays-on-loading).

## 0.3.3 (2026-12-23)

- **Corrigido o problema em que um clique logo após abrir o pop-up podia trocar para uma função diferente da escolhida.** As sessões abertas entram no topo da lista um instante depois e empurram as linhas para baixo. Uma linha que acabou de se mover agora ignora o mouse por meio segundo. Se o clique não fizer nada, clique de novo.
- **Corrigida a troca para outra função a partir de uma função acessada por dois perfis.** Ao fechar uma sessão aberta com um perfil e abrir a mesma função com o outro, a sessão podia manter o nome do primeiro perfil, e não era mais possível trocar para a função seguinte.
- **“Compartilhe o estado desta extensão”, em “Diagnóstico”, agora substitui os nomes por nomes fictícios.** Perfis, contas, funções, usuários e outros nomes aparecem como `profile-1` e assim por diante, e o mesmo nome recebe sempre o mesmo substituto. Se precisar dos originais, escolha “Incluir os nomes reais”.
- “Diagnóstico” traz um link para a [página de relato](https://yacchi.github.io/session-workspace/pt-BR/report.html), que avisa o autor sobre um problema sem publicá-lo. A extensão nunca envia o relatório sozinha.
- O aviso exibido quando o processo em segundo plano não responde e “Diagnóstico” agora têm link para a [Solução de problemas](https://yacchi.github.io/session-workspace/pt-BR/help.html).

## 0.3.2 (2026-12-22)

- **O popup mostra imediatamente a lista de funções salva.** Antes ele esperava a lista de sessões da AWS, e uma resposta lenta atrasava todas as funções. As sessões abertas são incluídas conforme as respostas chegam.
- Quando o processo em segundo plano da extensão não responde, o popup e a página de configurações não ficam mais presos no carregamento. Eles mostram como recuperar (desativar e reativar a extensão), as configurações salvas continuam visíveis e o relatório de diagnóstico ainda pode ser salvo.
- A extensão não mantém mais o processo em segundo plano ativo quando ele não é necessário. A permissão `idle` não é mais solicitada.

## 0.3.1 (2026-12-21)

- **A tabela da configuração efetiva pode ser filtrada com os mesmos botões de tag do popup.** Ficam só os perfis que têm todas as tags pressionadas, e os botões funcionam junto com o campo de busca.
- O lado direito da página de configurações agora vai até a borda inferior da janela; a versão foi para baixo do menu. Os controles acima da tabela ficam em uma linha, e o seletor de colunas pode ser recolhido.
- Explicações curtas de uma ou duas frases não quebram mais a linha antes da hora quando há espaço.
- Na lista de provedores, a coluna de rótulos tem a mesma largura em todos os cartões.

## 0.3.0 (2026-12-21)

- **Configurações da organização.** Um administrador pode distribuir Providers, regras de tags e configurações com um documento em um bucket da conta AWS da organização (`session-workspace-<account>-<region>-an`). Cada item é "fixo" (os usuários não podem alterá-lo) ou "recomendado" (um valor inicial). O local de leitura é indicado pela política gerenciada do Chrome, por um código de configuração ou por um `[sso-session]` no arquivo de configuração. Os usuários revisam o conteúdo uma vez, antes de ele ser aplicado pela primeira vez. Veja a [página para administradores](https://yacchi.github.io/session-workspace/pt-BR/admin.html).
- **A identidade que lê o S3 pode ser escrita como uma conta e um permission set.** Escreva `sws_s3_account_id` e `sws_s3_role_name` no `[sso-session]`. O permission set pode ser um padrão como `User*, GroupDev`: os padrões são testados da esquerda para a direita contra os permission sets atribuídos a você, e é usado o primeiro que corresponde a exatamente um. As mesmas poucas linhas podem ir para todos de uma equipe.
- `sws_s3_profile` foi aposentado. Se o arquivo de configuração o contiver, ele é reescrito com a conta e o permission set do perfil para o qual apontava. Quando isso não é possível (por exemplo, uma cadeia com `role_arn`), um aviso mostra as novas chaves.
- No editor de Providers, com a conexão estabelecida, a conta e o permission set podem ser escolhidos em listas.
- O comportamento adicionado na 0.2.1 que tratava o perfil de leitura como `default` quando a configuração obtida não tinha nenhum foi removido. Os perfis com `sso_session` na configuração obtida são os pontos de partida das cadeias.
- **A renovação automática foi removida.** Uma sessão expirada é reaberta com o botão **Retomar esta função** da página expirada, ou pelo pop-up, de modo que a extensão nunca emite uma nova sessão AWS que você não pediu. `sws_auto_renew` e `renew_before_minutes` são ignorados se existirem.
- **Somente o arquivo de configuração e o script são sincronizados.** Os Providers e as configurações de exibição são reconstruídos a partir do arquivo de configuração em cada dispositivo. A ordem de classificação, as colunas da tabela e os projetos AWS agora também podem ser escritos nele (`profile_order`, `effective_columns`, `aws_projects`). O que a 0.2.x deixava sincronizado é incorporado uma vez na primeira inicialização. Quando os dados sincronizados foram gravados por uma versão mais nova da extensão, o salvamento é interrompido e a extensão pede que seja atualizada.
- **Um portal do IAM Identity Center aberto é detectado e oferecido como novo Provider.** Com uma URL inicial no formato `ssoins-….portal.<region>.app.aws`, `sso_region` pode ser omitido.
- A lista de Providers é buscada de novo quando o pop-up ou a página de configurações é aberto e a lista é mais antiga que a duração do cache (60 minutos por padrão; configurável).
- **A página de configurações foi reorganizada.** O menu segue a ordem em que uma configuração é montada, as tags formam uma única tabela (contagem de perfis, arraste para reordenar) e as explicações são linhas curtas ao lado de cada campo, com links para este guia.
- Corrigido: perfis escritos à mão às vezes sumiam da lista depois de um Provider ser salvo.
- A página de configurações mostra a versão e aponta para o release no GitHub. Com os passos de [Verificar a versão instalada](https://yacchi.github.io/session-workspace/pt-BR/verify.html), você confere se a versão da Chrome Web Store foi compilada a partir do código deste repositório.

## 0.2.1 (2026-12-18)

- Quando vários Providers estão conectados, um nome de `source_profile` agora é procurado somente entre os perfis do Provider de onde veio. Antes, um nome usado por dois Providers (quase sempre `default`) podia iniciar uma cadeia de papéis a partir do perfil da outra organização, e a AWS recusava a troca.
- O `default` de um Provider que não está escrito na própria configuração dele agora significa o perfil com o qual o Provider lê sua configuração, identificado por Identity Center, conta e permission set em vez de pelo nome.
- Os nomes de conta deduzidos dos nomes de perfil são calculados separadamente para cada Provider, de modo que os nomes de um Provider não aparecem mais nos perfis de outro.

## 0.2.0 (2026-12-18)

- **As tags colorem a lista.** O script padrão marca cada perfil como `admin`, `poweruser` ou `readonly` a partir do nome do papel, e a seção Tags das configurações dá uma cor a essas tags. As regras são adicionadas uma vez e você pode alterá-las. Uma cor pode ser digitada como código (`#c0392b`). Uma configuração decide se a cor de uma tag prevalece sobre um `color` indicado pelo próprio perfil, para configurações coladas do AESR.
- **Todo perfil leva o nome do seu Provider como tag.**
- **Escolha várias tags no pop-up.** A lista mostra os perfis que têm todas elas, e a escolha permanece quando o pop-up é aberto de novo. Ela fica guardada somente neste dispositivo, de modo que um computador de trabalho e um pessoal podem começar cada um com suas próprias tags.
- **Ajuda ao lado de cada configuração.** Um "?" ao lado de uma configuração abre uma explicação curta com uma animação do que ela faz.
- **Providers no arquivo de configuração.** Um Provider pode ser declarado em uma seção `[sso-session]`, e as regras de tags e as configurações são mantidas na configuração como INI, de modo que um único arquivo descreve toda a configuração.
- **Chaves do S3 com variáveis.** Uma URL do S3 pode conter o nome ou o e-mail do usuário conectado (`{sso_user_name}`, `{sso_email}`, `{sso_attr:localpart}`); os detalhes do Provider mostram a chave com eles preenchidos.
- Uma busca que falha agora é informada em vez de manter em silêncio os perfis antigos, e objetos do S3 armazenados como `binary/octet-stream` são lidos.
- Os textos da tela foram reescritos em palavras simples, usando os nomes que a AWS usa.

## 0.1.0 (2026-12-14)

A primeira versão.
