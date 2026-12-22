# Migrando do AWS Extend Switch Roles

O Session Workspace lê a configuração do AWS Extend Switch Roles (AESR) sem alterações. Ela usa o mesmo formato INI do arquivo de configuração compartilhado da AWS (`~/.aws/config`), que o Session Workspace também lê.

1. Nas opções do AESR, copie a configuração inteira.
2. [Instale o Session Workspace](https://chromewebstore.google.com/detail/ebjgfmbkkbcpofhpjhhonahibpplednf) e abra a página de configurações.
3. Abra **Arquivo de configuração**, cole o conteúdo e clique em **Ativar configuração**.
4. Abra **Configuração efetiva** para conferir se todos os perfis estão lá e se podem ser abertos.

As chaves do AESR continuam com o mesmo significado: `aws_account_id`, `role_name`, `role_arn`, `source_profile`, `target_role_name`, `color`, `region`, `image` e `role_name_display`.

## O que muda

- Cada perfil abre como uma sessão própria do Console, pelo login multissessão da AWS, então várias contas ficam abertas lado a lado. Com **Agrupar as guias do Console por conta** ativado, as guias de cada conta ficam em um grupo de guias próprio. Produção e desenvolvimento abertos lado a lado, diferenciados pelo grupo de guias e pela cor do cabeçalho
- Outra função da mesma conta abre ao lado da que você está usando, ou no lugar dela; o pop-up pergunta qual você prefere. Abrindo outra função da mesma conta ao lado da atual
- Quando uma sessão expira, a página mostra o botão **Retomar esta função**, que traz a mesma página de volta. Retomando uma página expirada pelo botão
- Além do INI colado, os perfis podem vir do [IAM Identity Center, do S3, de um serviço local ou de projetos da AWS](https://yacchi.github.io/session-workspace/pt-BR/providers.html).
- Tags e um script definem como o pop-up aparece. Veja [Moldando a lista](https://yacchi.github.io/session-workspace/pt-BR/customize.html).
- A sincronização é opcional: as configurações ficam só neste dispositivo, a menos que você ative a sincronização do Chrome em **Sincronização da configuração**.

Você pode manter as duas extensões instaladas enquanto testa.
