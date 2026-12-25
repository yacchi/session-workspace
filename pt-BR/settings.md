# Página de configurações

A página de configurações mantém seus textos curtos. Os detalhes estão reunidos aqui. A maioria dos itens também pode ser escrita na seção `[sws-settings]` do arquivo de configuração, com as chaves indicadas abaixo.

## Sincronizar as configurações {#sync}

Escolha onde as configurações são guardadas: **Somente este navegador** ou **Chrome sync**. Essa escolha em si não é sincronizada.

### O que é sincronizado

O Chrome sync leva apenas duas coisas:

- o arquivo de configuração
- o script

As configurações, as regras de tags, os ajustes de exibição e os Providers do IAM Identity Center e de projetos da AWS estão escritos no arquivo de configuração. Os outros dispositivos os reconstroem a partir do arquivo de configuração recebido.

### O que fica no dispositivo

- Providers de serviço local
- Providers do S3 que não definem conta e conjunto de permissões para a leitura
- Providers que não puderam ser gravados no arquivo de configuração (por exemplo, porque o nome já está em uso)
- Credenciais (tokens de acesso, segredos de cliente OIDC, credenciais temporárias da AWS)
- O log de diagnóstico, a lista de sessões e as trocas em andamento
- A posição da janela de aprovação e o último item aberto na página de configurações
- O que cada Provider buscou e o registro das buscas (use Fetch para refazê-los a partir do Provider)

### Tamanho

O Chrome sync tem um limite de tamanho. O arquivo de configuração e o script compartilham um único limite, mostrado como "Total usado / 96 KB". Os tamanhos são medidos depois da compressão.

Quando não há espaço suficiente, o item não é sincronizado e fica guardado somente neste navegador. Outras extensões e dispositivos também usam o mesmo espaço do Chrome sync.

### Dados de uma versão mais nova

Se os dados sincronizados foram escritos por uma versão da extensão mais nova do que a que você usa, este navegador não os sobrescreve. A gravação é recusada e a página pede que você atualize a extensão. Depois de atualizar, a sincronização continua com os dados mais recentes.

### Cópias de versões anteriores

Até a 0.2.x, as configurações, as regras de tags e os Providers eram sincronizados separadamente. Depois da atualização, essas cópias antigas são importadas uma vez para o arquivo de configuração e então removidas da área de sincronização.

### Voltar atrás

Ao voltar para **Somente este navegador**, as configurações sincronizadas são copiadas para este navegador. A cópia sincronizada é mantida para que outros dispositivos continuem a usá-la.

## Papéis na mesma conta {#same-account}

É o que acontece quando você escolhe outro papel da mesma conta da aba que está vendo. Se escolher um papel de outra conta, uma sessão a mais é aberta, como de costume.

### De onde a troca parte

Por padrão, a troca parte da sessão do `source_profile`, como em `~/.aws/config`. Ao ativar **Trocar a partir de uma sessão aberta da mesma conta** (`same_account_switching`), se a sessão do `source_profile` não estiver aberta mas exatamente uma sessão da mesma conta estiver, a troca parte dela.

Isso não adiciona permissões. A solicitação é a mesma que a página de troca de papel da AWS envia, e o sucesso depende da política de confiança do papel.

### Ao escolher outro papel

**Ao escolher outro papel da mesma conta** (`same_account_entry`) define o comportamento.

| Valor | Comportamento |
| --- | --- |
| `ask` (padrão) | Pergunta a cada vez se deve adicionar ou substituir, porque substituir fecha uma sessão. |
| `add` | O comportamento usual da AWS. Cada papel abre em uma sessão própria, então há uma sessão a mais. |
| `replace` | Fecha a sessão que você está vendo, troca e reabre a página atual na nova sessão. O número de sessões não aumenta. |

Ao substituir, a troca também parte da sessão de origem, então os papéis não precisam confiar uns nos outros.

Se você marcou **Lembrar esta escolha** na caixa de confirmação, pode alterá-la aqui.

Escolhendo outro papel da mesma conta

## Mudanças no AWS Console {#console}

São as mudanças que a extensão faz nas páginas do AWS Console. Cada uma pode ser desativada separadamente. No arquivo de configuração, use estas chaves em `[sws-settings]`.

As oito vêm ativadas por padrão.

| Item | Chave | O que faz |
| --- | --- | --- |
| Colorir o cabeçalho com a cor do Profile | `console_header_tint` | Se o Profile para o qual você trocou tem cor, o cabeçalho do Console assume essa cor. |
| Manter a aba que você está vendo ao sair | `console_quiet_sign_out` | Depois de sair, a AWS vai para o seletor de sessões. Isso faz essa ida em uma aba em segundo plano e deixa sua página como estava. |
| Evitar que o menu da conta fique cortado em japonês | `console_japanese_menu_fit` | Em japonês, o menu da conta da AWS não cabe na largura e os botões da borda exigem rolagem. O menu é alargado até a largura do conteúdo. |
| Agrupar as abas do Console por conta | `console_tab_grouping` | Coloca as abas de cada conta em um grupo de abas. Ativado por padrão. O nome do grupo é `aws_account_name` ou, se não houver, o alias da conta; contas sem nome não são agrupadas. Abas de grupos criados por você não são movidas. |
| Mostrar nomes de Profile no seletor de sessões | `console_session_chooser_names` | O seletor de sessões da AWS mostra as sessões como número da conta e nome do papel. Isso adiciona o nome do Profile no início de cada cartão. O texto da AWS não muda. |
| Mostrar o seletor de sessões para links sem conta, mesmo com apenas uma sessão | `console_ask_before_sole_session` | Quando um link do Console não indica a conta e há só uma sessão aberta, a AWS abre o link nessa sessão sem perguntar, mesmo que ele fosse para outra conta. Esta opção mostra antes o seletor de sessões da AWS. Veja a [ajuda](https://yacchi.github.io/session-workspace/pt-BR/help.html#session-chooser). |
| Não ir para outra sessão ao fechar a caixa de sessão expirada | `console_signed_out_dialog_guard` | Quando uma sessão expira, a AWS mostra uma caixa; clicar fora ou pressionar Esc leva a outra sessão sem perguntar. Isso desativa essas ações. Ao pressionar "Entrar novamente", a mesma página é recarregada. |
| Mostrar um botão de retomar em páginas expiradas | `console_resume_prompt` | Mostra o botão "Retomar esta função" em uma página cuja sessão expirou. Nada acontece até você pressioná-lo. Com a opção desativada, ainda é possível reabrir o perfil pelo pop-up. |

O botão de retomar em uma página expirada

## Quando os Providers são buscados de novo {#cache}

A lista de Providers (contas e papéis) é buscada de novo:

- ao abrir o pop-up ou a página de configurações, se o tempo desde a última busca passou do **Tempo até buscar a lista de novo**
- logo após entrar ou conectar
- logo após uma troca de papel ser recusada porque o papel não está atribuído a você
- sempre que você pressionar **Fetch**

O tempo é **Minutos até buscar a lista novamente** (`provider_cache_max_age_minutes`). O padrão é 60 minutos e o mínimo é 10. Escolha **Somente manual** para desativar a atualização por tempo acima.

## Aparência {#appearance}

- **Tema** (`theme`): seguir o navegador, claro ou escuro.
- **Idioma** (`locale`): seguir o navegador ou escolher um idioma.
- **Ordem** (`profile_order`): a ordem dos Profiles no pop-up: por nome, por frequência de uso ou por `sws_priority`. Com `sws_priority`, valem os pesos das [regras de tags](https://yacchi.github.io/session-workspace/pt-BR/customize.html#tag-rules).
- **Colunas** (`effective_columns`): as colunas da tabela da [configuração efetiva](https://yacchi.github.io/session-workspace/pt-BR/customize.html#effective-configuration).
- **Priorizar a cor da tag sobre a cor do Profile** (`prefer_tag_color`): quando ativado, um Profile que se enquadra em uma regra de tag com cor assume a cor da regra mesmo que tenha `color` própria. Use quando todos os Profiles têm `color`. Os pesos de ordenação não mudam.

## Atualizar a extensão {#update}

O navegador baixa as novas versões sozinho, mas não as aplica enquanto a extensão está em uso. Quando uma fica pronta, o popup mostra o número da versão e o botão **Atualizar**.

Para verificar por conta própria, clique em **Verificar atualizações** abaixo do número da versão, no fim da página de configurações. Atualizar fecha a página de configurações, então salve suas alterações antes.
