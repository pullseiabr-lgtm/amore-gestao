# Agente Takeat → Painel Amore: contrato de gravação das vendas

O agente entra no PDV Takeat, coleta as vendas e grava na tabela `takeat_vendas_itens` do Supabase do painel.
O painel faz o resto sozinho: cruza com as fichas técnicas e com o estoque (tela **Estoque × Vendas**).

## Como gravar

- Endpoint: `POST https://xdwnsqkzgopymufsuccr.supabase.co/rest/v1/takeat_vendas_itens?on_conflict=loja,origem_id`
- Cabeçalhos: `apikey` e `Authorization: Bearer <SERVICE_ROLE_KEY>` (a chave fica só no servidor do agente, nunca no painel nem em arquivo público), `Content-Type: application/json`, `Prefer: resolution=merge-duplicates,return=minimal`.
- Corpo: lista de itens (pode enviar centenas por chamada).

| Campo | Obrigatório | Regra |
|---|---|---|
| `loja` | sim | Exatamente `Amore CD`, `Amore Paiva` ou `Flow CD` |
| `data` | sim | Data da venda **no horário de Brasília** (AAAA-MM-DD). O Takeat devolve em UTC: some 3 h antes de pegar a data |
| `origem_id` | sim | Id **estável** do item (ex.: `<id da comanda>-<id do item>`). É a chave que impede duplicar |
| `produto_nome` | sim | Nome do produto como aparece no Takeat. A ficha técnica é encontrada por este nome (sem diferenciar maiúsculas e acentos) |
| `qtd` | sim | Quantidade vendida |
| `valor` | não | Valor total do item |
| `tipo` | não | `produto` (padrão) ou `complemento` (adicionais) |
| `cancelado` | não | `true` quando o item for cancelado ou estornado |
| `comanda`, `produto_ref`, `canal` | não | Para rastreio |

## Regras importantes

1. **Reenviar é seguro.** Mesmo `loja` + `origem_id` atualiza o registro, não duplica.
2. **Cancelamento e estorno:** reenvie o mesmo item com `cancelado: true`. O consumo é recalculado na hora. Nunca apague registros.
3. **Janela do Takeat:** a API externa devolve no máximo 3 dias por consulta. Para recuperar atrasos, reenvie os dias perdidos (o reprocessamento é automático).
4. **Complementos** (adicionais) entram como itens separados com `tipo: "complemento"`, e cada um precisa de ficha técnica própria.
5. **Combos** entram como o produto combo; a ficha do combo desmembra nos pratos. Não envie também os pratos do combo, para não baixar em dobro.
6. Frequência sugerida: a cada 30 a 60 minutos durante o expediente e uma coleta final após o fechamento do caixa.
7. O campo `atualizado_em` mostra no painel a hora da última coleta. Se ficar velho, o gerente vê.

## O que o painel faz com os dados

Consumo teórico do dia = vendas válidas × ficha técnica (com semielaborados e combos desdobrados, perda técnica e conversão g↔kg, ml↔l).
Estoque esperado = inicial + entradas − consumo teórico − perdas − outras saídas. A diferença para a contagem física aparece em quantidade e em R$.
Produtos vendidos sem ficha técnica aparecem como pendência.
