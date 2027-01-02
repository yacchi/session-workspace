# Moldando a lista

## Tags

As tags classificam os perfis, mas uma tag não faz nada sozinha até você configurar regras em **Tags** na página de configurações. Uma tag só vem do nome de uma função ou de uma conta quando uma regra abaixo tem uma condição.

### Escrevendo tags

- No INI, coloque-as em `sws_tags`, separadas por vírgula. Uma tag tem de 1 a 32 caracteres: letras minúsculas, dígitos, `.`, `_` e `-`, começando por letra ou dígito. Uma tag inválida é descartada com um aviso, e no máximo 16 são mantidas.
- No script, `arw.tag(tag, match)` aplica `tag` a todo perfil que `match` selecionar. `match` pode ser um nome de perfil, uma RegExp testada contra o nome ou uma função que recebe o perfil. As tags definidas por outras linhas são mantidas.

### Regras de tags {#tag-rules}

A seção **Tags** é uma única tabela. Primeiro vêm as tags com regra, na ordem das regras. Abaixo vêm as tags sem regra, cada uma com um botão **Adicionar regra**. A coluna **Perfis** conta os perfis que têm a tag na [configuração efetiva](https://yacchi.github.io/session-workspace/pt-BR/customize.html#effective-configuration). Pode haver até 32 regras. Uma regra tem:

- **Aplicar se** (versão 0.7.0 ou posterior): aplica a tag automaticamente às funções que atendem a uma condição. Vazio significa que não é aplicada automaticamente. Veja [Como escrever uma condição](https://yacchi.github.io/session-workspace/pt-BR/customize.html#tag-conditions).
- **Listagem**: **Sempre listar** (o padrão) ou **Listar somente ao pesquisar**. Um perfil com uma tag listada só na pesquisa fica fora do pop-up até você pesquisar ou escolher a tag.
- **Cor**: vale para um perfil com a tag que não tenha `color` própria.
- **Peso de ordenação (sws_priority)**: usado como `sws_priority` (−1000000 a 1000000) quando o pop-up é ordenado **Por sws_priority**.

As regras são lidas de cima para baixo; quando várias se aplicam, vale a de cima. Para reordenar, arraste a alça (⋮⋮) à esquerda da linha, use os botões **↑** e **↓** ou pressione Alt+↑ e Alt+↓ com o foco na alça. Essa ordem é a das seções `[sws-tag]` do arquivo de configuração e é sincronizada com ele. O `color` e o `sws_priority` do próprio perfil valem mais que qualquer regra.

A tabela de regras de tags

No pop-up, cada tag com regra ganha um botão. Clicar nele lista apenas os perfis com essa tag, e clicar de novo limpa o filtro.
Ao ativar **Priorizar a cor da tag sobre a cor do Profile** (`prefer_tag_color`), um Profile que se enquadra em uma regra de tag com cor assume a cor da regra mesmo que tenha `color` própria. Use quando todos os Profiles têm `color`. Os pesos de ordenação não mudam.

Filtro por tag

### Como escrever uma condição {#tag-conditions}

Escreva a condição no campo abaixo do nome da tag ou como `match` na seção `[sws-tag]` do arquivo de configuração.

```
Account(`*prod*`) && Role(`*Admin*`)
Account(`*prod*`, `111122223333`) && !Role(`*ReadOnly*`)
```

- `Account` é comparado com o nome da conta. Exatamente 12 dígitos são comparados com o ID da conta.
- `Role` é comparado com o nome da função.
- Coloque cada nome entre `` ` `` ou `"`. Separe vários nomes com vírgulas; basta que um corresponda. `*` é qualquer texto, e maiúsculas e minúsculas não são diferenciadas.
- `&&` é e, `||` é ou, `!` é não. Parênteses agrupam condições.

As condições são aplicadas depois do script. Elas só adicionam tags e nunca removem uma definida em outro lugar. As regras padrão `admin`, `poweruser` e `readonly` também usam condições. Se você editou o script, a marcação na sua cópia continua funcionando como está. Para uma escolha que uma condição não consegue expressar, use `arw.tag` no script.

## O script {#script}

Toda fonte passa por um único script JavaScript, que a transforma em perfis e decide nomes, cores, tags e filtragem. Um script padrão já vem instalado e você não precisa mexer nele. Para mudar algo, edite-o em **Script** e clique em **Testar sem salvar** para ver o resultado na sua configuração real antes de salvar.

O script e sua execução de teste

Os tipos estão em [`examples/script.d.ts`](https://github.com/yacchi/session-workspace/blob/main/examples/script.d.ts) e aparecem ao lado do editor. Se você deixar esse arquivo junto do seu script, o seu editor passa a verificá-lo.

### Moldando o pop-up

Além de `pipeline`, o script pode declarar duas funções opcionais:

- `controls(context)` retorna até 6 alternadores e seletores exibidos no painel esquerdo do pop-up. O estado deles fica só neste navegador.
- `visibleProfiles(profiles, context)` retorna os perfis a listar, em ordem. O contexto inclui o estado dos controles, a conta da guia ativa, as sessões abertas e os nomes de perfil que podem ser abertos agora.

Cada chamada tem limite de 500 ms. Se uma função lançar um erro, retornar um valor inválido ou demorar demais, o pop-up usa a lista padrão naquela abertura.

```js
function controls(context) {
  return [
    { kind: "toggle", id: "showArchive", label: "Show archived profiles" },
  ];
}

function visibleProfiles(profiles, context) {
  return profiles
    .filter((p) => context.controls.showArchive || !p.tags.includes("archive"))
    .map((p) => p.name);
}

const pipeline = [
  arw.tag("archive", /^legacy-/),
];
```

Depois disso, o pop-up ainda aplica a pesquisa, os botões de tag, as tags listadas só na pesquisa e o escopo de conta da página ativa.

## A configuração efetiva {#effective-configuration}

**Configuração efetiva** na página de configurações mostra cada perfil realmente em uso, depois de todas as fontes e do script: conta, função, cor, tags, de onde veio, quantas vezes você o usou e se pode ser aberto agora. Um perfil que não aparece ali não é usado em lugar nenhum.

No campo acima da tabela você busca por nome ou conta. Os botões de tag filtram como no popup: ficam só os perfis que têm todas as tags pressionadas.

A configuração efetiva
