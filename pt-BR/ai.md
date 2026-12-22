# Configurando com um agente de IA

Na página de configurações, há duas maneiras de compartilhar sua configuração com uma IA:

- **Copiar mensagem** copia uma mensagem com os tipos, o script atual e o formato da sua entrada. Cole em um chat como o claude.ai e traga a resposta de volta você mesmo.
- **Perguntar a um agente de AI** copia um pedido para um agente de código, como o Claude Code. O pedido inclui um pequeno programa-ponte, que o agente executa com Node.js na sua máquina. Por ele, o agente lê sua configuração, verifica e pré-visualiza um rascunho, envia uma alteração e busca os providers de novo.

As alterações enviadas pela IA aparecem na página de configurações e só valem depois que você as adota.

## O que é enviado {#what-is-sent}

**Incluir os valores reais da entrada** controla o que chega à IA:

- **Desativado**: os tipos e a quantidade das fontes, o formato da configuração manual e da efetiva, nomes de chaves conhecidas, o script atual como foi escrito e suas configurações. As regras de tags vão só como contagem. Nomes e valores dos perfis não são enviados.
- **Ativado**: os valores reais também, incluindo IDs de conta, nomes de função, URLs de início e nomes de perfis.

Tudo o que é enviado vai para o serviço da IA.

## Deixar a IA adotar

Vem desativado, vale só para a conexão atual e nunca é salvo. Enquanto está ativado, a IA pode adotar as próprias alterações na configuração manual, nas configurações, no script e, em um provider existente, no nome, no estado de ativação e na identidade de busca.

A IA nunca adiciona nem exclui um provider, nem muda de onde ele lê, nem mexe em login, sincronização ou multissessão. Isso só você altera, na página de configurações.

## A ponte local

- Ela escuta apenas em 127.0.0.1 e recusa qualquer outro cabeçalho Host.
- O pedido copiado e o `arw-bridge.mjs` salvo contêm um segredo, e quem o tiver é tratado como o agente. Trate-os como uma senha.
- A página de configurações só envia esse segredo depois que a ponte prova que conhece um segundo segredo, vindo do mesmo pedido.
