# 🧭 Meu Roteiro

Planejador de viagens pessoal com:
- voos, hospedagens e aluguel de carro;
- roteiro dia a dia no mapa, com rotas e distâncias;
- controle dos gastos durante a viagem, comparando o previsto com o gasto.

Funciona no navegador do computador e pode ser instalado no celular como app (PWA).

Não tem dependências nem etapa de build: é HTML/CSS/JavaScript puro com algumas funções serverless na pasta `api/`. **Não precisa de cartão de crédito em nenhum serviço.**

---

## O que ele faz

| Aba | Para quê |
|---|---|
| **Roteiro** | Adicione restaurantes, passeios e atrações buscando pelo nome/endereço ou tocando no mapa. Distribua os lugares pelos dias, defina horários e custos previstos. Cada dia aparece no mapa com uma cor e a rota hotel → paradas → hotel, com o tempo de deslocamento entre as paradas. |
| **Gastos** | Lance o que você gastou em segundos: digite o valor, toque na categoria e dê Enter. O campo volta pronto para o próximo lançamento. O app abre direto no dia de hoje e mostra o gasto do dia contra o previsto. |
| **Reservas** | Dados da viagem e orçamento diário, voos (com endereço dos aeroportos), hospedagens e **aluguel de carro** no formato do voucher. |
| **Resumo** | Previsto × gasto por categoria e por dia, quanto falta, km percorridos. |

### Voos e aeroportos
Cada voo aparece como um cartão de embarque. Em "Editar voo", informe:
- o endereço dos aeroportos de partida e de chegada (🔎 busca, 📍 marca no mapa);
- se quiser, o trecho (ida, volta ou entre cidades).

Com os dois aeroportos no mapa, o app calcula a **distância de avião** em linha reta e desenha o arco do voo. Ela fica separada dos km por terra e **nunca entra no carro**. No dia da chegada, a rota começa no aeroporto; no dia da volta, termina nele.

### Pacotes de reservas e cenários
**Pacotes (aba Reservas):** voos, hospedagens e carro ficam dentro de um **pacote**.
- Em **＋ Novo pacote**, copie o pacote atual (e troque só o que muda) ou comece vazio. Dê um nome, como "Econômico" ou "Conforto".
- Toque num pacote para torná-lo o **vigente**. Tudo troca de uma vez: o que existe em um pacote não aparece no outro.
- Cada pacote mostra o total das reservas e a diferença em relação ao vigente. Use ✎ para renomear e ✕ para excluir.
- Roteiro, refeições e gastos são os mesmos em todos os pacotes.

**Alternativas de passeio (aba Roteiro):** no cartão do passeio, toque em **⇄ Alternativa** e busque outro lugar. As alternativas aparecem abaixo do passeio; toque em **Usar** para trocar. Só a escolhida entra no roteiro, nas rotas e nos custos.

**Cenários (aba Resumo):** **＋ Salvar escolhas atuais** guarda o pacote vigente, os passeios escolhidos e os restaurantes escolhidos.
- Os cenários aparecem lado a lado, com o total e a diferença para as escolhas atuais.
- **Aplicar** volta tudo de uma vez.
- Ao excluir um pacote, os cenários que dependiam dele também saem.

### Celular: mapa em todas as abas
- No celular, o mapa aparece no topo de todas as abas (Roteiro, Gastos, Reservas e Resumo).
- **⤢ Só o mapa** esconde os cadastros e deixa o mapa em tela cheia; **☰ Mostrar cadastros** volta.
- **▴ Esconder mapa** tira o mapa de todas as abas (útil para lançar gastos rápido); **🗺️ Mostrar mapa** traz de volta. A escolha fica salva no aparelho.

### Cancelar ou excluir uma viagem
- **Na tela inicial:** toque em ⋯ no cartão da viagem.
- **Dentro da viagem:** use a aba Reservas → **Gerenciar viagem**.

| Ação | O que acontece |
|---|---|
| **Cancelar** | A viagem sai da lista principal e vai para a aba **Canceladas**, com tudo guardado. Dá para abrir e **reativar** quando quiser. |
| **Excluir** | Apaga a viagem com reservas, roteiro e gastos, também da nuvem. Não dá para desfazer; exporte um backup antes se quiser guardar uma cópia. |

### Refeições (almoço e jantar)
Na visão de cada dia, o bloco **Refeições** mostra:
- ☕ **Café da manhã:** sempre no hotel do dia.
- 🍽️ **Almoço** e 🌙 **Jantar:** toque em "＋ Opção" para adicionar quantos restaurantes quiser. Cada opção tem:
  - custo **por pessoa** (o app multiplica pelo número de pessoas);
  - **faixa de preço**: $ barato, $$ médio, $$$ caro;
  - **estilo**: à la carte, rodízio, por quilo, buffet, lanche, petiscos/bar, barraca de praia, café/doceria.
- Marque a opção escolhida no círculo. **Só a escolhida entra no roteiro e na rota do dia**, encaixada pelo horário (padrão 12h30 no almoço, 20h no jantar). As outras ficam guardadas como alternativas.

Previsto de cada refeição:
- com restaurante escolhido: o custo dele;
- só com opções: a média das opções;
- sem nada: o orçamento por pessoa de almoço/jantar (Reservas → Orçamento diário).

### Passeios
Cada passeio tem **duração esperada** (30 min até o dia inteiro). O dia mostra o tempo em passeios mais o tempo de deslocamento.

**Atrações do passeio:** no cartão do passeio, toque em **🎟️ Atrações** para abrir a lista com o nome e o preço por pessoa de cada atração (preço vazio = não sei; 0 = grátis). Toque na **⭐** nas que mais te interessam. O modal mostra a soma das ⭐ por pessoa e para o grupo, e o botão **Usar ⭐ como custo do passeio** coloca essa soma no custo.
No cartão, as ⭐ viram um **checklist recolhido** ("⭐ Quero ver 1/3"): toque para abrir e marque o que já visitou.

**Local e trajeto das atrações:** no modal, cada atração é uma linha com ⭐, nome, modo, local e preço. Toque nela para editar (uma por vez):
- **🔎 Buscar local** (procura pelo nome perto do passeio e mostra até 5 resultados com a distância) ou **📍 Marcar no mapa** (o modal fecha, você toca no mapa e ele reabre).
- **Como chegar** até ela, vindo da anterior: 🚶 A pé, 🚲 Bike, 🚗 Carro ou 🚐 Táxi/app. O padrão é a pé.

**Ordem das atrações** (é a ordem do trajeto):
- **Arraste pela alça ⋮⋮** à esquerda de cada atração. Funciona com o dedo no celular e com o mouse.
- Ou abra a atração e use **↑ Subir / ↓ Descer**. Também dá para focar a alça e usar as setas do teclado.
- O "Como chegar" da primeira atração passa a valer a partir da entrada do passeio. Os km e o trajeto se atualizam sozinhos.

Com atrações cadastradas, o cartão do passeio mostra **🎟️ N atrações · ⭐ · 📏 km · tempo** (quando o trajeto já foi calculado). Ao tocar, abre os **Detalhes** do passeio:
- O trajeto começa na **entrada do passeio** e passa pelas atrações localizadas na ordem da lista: só as ⭐ (se houver) ou **Todas**.
- Cada trecho mostra o modo, o tempo e os **km**. No topo ficam o total de km e de deslocamento e os km por modo.
- O mapa mostra só o passeio, as atrações numeradas (⭐ em amarelo) e as rotas entre elas, e cada atração tem 🧭 para navegar até ela.
- Esses km ficam só nos detalhes. Eles não entram no total de km nem no combustível da viagem.

### Hospedagem: horários e chegada
Em cada hospedagem dá para informar o **horário do check-in**, o **horário do check-out** e a **previsão de chegada**.
- O cartão mostra os três horários. Se você chega **antes do check-in**, aparece um aviso para pedir early check-in ou guardar as malas.
- No roteiro, o hotel do dia de entrada mostra "check-in 15:00 · chegada prevista 13:30", e o do dia de saída mostra "check-out até 11:00".

### Transfer da hospedagem
Na edição da hospedagem, a seção **🚐 Transfer** tem duas opções, cada uma com valor, horário e empresa/contato:
- **🛬 Transfer de chegada:** no dia do check-in, o roteiro vai do aeroporto (ou do hotel anterior) **direto para a hospedagem deixar as malas**, num trecho de transfer, e os passeios do dia saem de lá. É igual à retirada do carro logo após o desembarque.
- **🛫 Transfer de saída:** no dia do check-out, depois dos passeios o roteiro **volta à hospedagem pegar as malas** e segue de transfer até o aeroporto (ou o próximo hotel).
- A origem e o destino aparecem na própria opção (ex.: "Aeroporto MCZ → Pousada Mar Azul"). Eles vêm do voo do dia (com aeroporto no mapa) ou da hospedagem anterior/seguinte.
- **Troca de hotel:** quando o check-out de uma hospedagem é no mesmo dia do check-in da seguinte, a **saída de uma e a chegada da outra são o mesmo transfer**. Ele aparece espelhado nos dois cartões (🔗), e editar ou desmarcar em qualquer um muda o mesmo valor, horário e contato. O valor conta uma vez só. No roteiro desse dia: hotel anterior (pegar as malas) → 🚐 → novo hotel (deixar as malas) → passeios. O transfer acontece no horário informado (passeios antes desse horário ficam antes dele) ou, sem horário, logo após o check-out.
- O valor aparece no cartão ("+ R$ 170 transfer"), entra no **Resumo** como "🚐 Transfers", junto com as reservas (como já pago), e no custo do pacote.

### Link da reserva
Hospedagem, voo e aluguel de carro têm o campo **Link da reserva**. Cole o endereço (pode ser sem o "https://") e o cartão ganha o botão **🔗 Abrir reserva**. Só links http/https são aceitos.
- No voo, o botão **🔗 Reserva** fica no canhoto do bilhete, abaixo do preço.
- **Abrir no app (celular):**
  - **Android:** o botão pede ao sistema para abrir o link no app da empresa (Booking, Azul, Localiza…). Se o app estiver instalado e registrado para aquele site, ele abre direto. Se houver mais de uma opção, o Android pergunta qual usar. Sem app, abre no navegador.
  - **iPhone:** o iOS abre o app sozinho quando o site da empresa permite. Se abrir no navegador, **segure o botão** e escolha "Abrir em <app>" (quando o app aparece no menu). Depois o iOS costuma lembrar a escolha.
  - Funciona melhor com o link da "minha reserva" do site da empresa do que com links de e-mail encurtados ou de rastreamento.

### Desativar um passeio
No cartão do passeio, **⏸ Desativar** tira o passeio do roteiro **sem apagar**: ele sai da rota, dos custos, do mapa, do Hoje e do Resumo.
- Os desativados ficam numa lista recolhida no fim do dia ("⏸ 1 passeio desativado"), com **▶ Reativar**, que devolve o passeio ao mesmo dia e posição, e ✕ para remover de vez.

### Mapa mais limpo de longe
- Pinos que ficariam um em cima do outro viram um **grupo com a contagem** (ou "1·2·3" quando são até 3 paradas numeradas). **Toque no grupo para aproximar**: os pinos se separam.
- Um grupo com lugares de vários dias mostra **as cores dos dias lado a lado**, em faixas.
- **Hospedagens** (e aeroportos e locadoras) nunca entram num grupo e ficam sempre por cima. O que cairia em cima delas aparece logo ao lado.
- De longe, as linhas ficam mais finas e os rótulos de km do Modo km somem. Eles voltam ao aproximar.
- Com zoom bem próximo, nada é agrupado.

### Vários aparelhos (sem sobrescrever)
Celular e computador podem ficar abertos ao mesmo tempo.
- **Cada gravação confere a versão:** o aparelho diz em qual versão da nuvem ele se baseou. Se outro aparelho gravou antes, o servidor **não sobrescreve**. O app baixa a versão nova, **junta as duas** e grava o resultado. Aparece o aviso "🔄 Juntei com alterações feitas em outro aparelho".
- **Como a junção funciona:** item por item (viagens, passeios, restaurantes, gastos, reservas, atrações, mala…) e campo por campo. Um item novo de qualquer lado entra; um item apagado num lado sai, a não ser que o outro lado o tenha alterado depois. Só se **o mesmo campo** foi alterado nos dois vale o do aparelho que gravou por último.
- **Ao voltar para o app** (trocar de aba ou de app, desbloquear o celular) e **a cada minuto** com ele aberto, o app busca o que mudou em outros aparelhos e atualiza a tela ("🔄 Atualizado…").
- Com um **modal aberto** (ou enquanto você digita), o app espera para trocar os dados e envia ao fechar. A cópia no aparelho é salva na hora.
- **Sem internet:** as alterações ficam guardadas no aparelho e são juntadas com as da nuvem quando ele voltar a ficar online e o app for aberto.
- Restaurar um **backup** continua substituindo tudo, de propósito.
- Não precisa mudar nada no Supabase: a coluna `updated_at` da tabela já serve como versão.

### Gastos
- **Lançar:** digite o valor, escolha a categoria e, se quiser, a descrição. Os atalhos abaixo da descrição trazem as que você mais usa (ex.: "Uber"). Um toque preenche a descrição e a categoria sem apagar o valor. Em **Lançar em** dá para escolher outro dia da viagem sem trocar de aba.
- **Gasto × previsto por categoria:** abaixo da barra do dia aparece, por exemplo, "🍽️ R$ 140 de R$ 120 · 🎟️ R$ 0 de R$ 150". Fica em vermelho a categoria que passou do previsto. Compras e outros aparecem como "fora do previsto".
- **Todos:** o primeiro chip lista todos os gastos da viagem, agrupados por dia e com o subtotal de cada um, e mostra o total gasto contra o previsto dos dias.
- **Alterar um gasto:** toque no lançamento para abrir o modal e mudar **valor, data, categoria e descrição**. Só grava ao tocar em **Salvar** (Cancelar descarta). **Apagar** também fica no modal.
- **Desfazer:** depois de lançar, alterar ou apagar, o aviso traz o botão **Desfazer** por alguns segundos.
- **Forma de pagamento:** Pix, Débito, Crédito ou Dinheiro, opcional (toque de novo para desmarcar). O app lembra a última usada. Ela aparece em cada lançamento, pode ser alterada no modal, e o card "Total na viagem" mostra **quanto foi em cada forma** (útil para conferir a fatura do cartão).
- **Categorias:** Comida, Passeios, Passeio c/ fotos, Day use, Transporte, Combustível, Pedágio/Estac., Fotos, Farmácia, Compras, Presentes e Outros, em pílulas compactas. Day use e Passeio c/ fotos contam junto com **Passeios** no comparativo com o previsto. Fotos, Farmácia e Presentes têm linha própria no Resumo e aparecem como "fora do previsto" no dia.

### Timeline do dia: cartões compactos e edição em modal
Na visão de um dia, cada passeio e restaurante aparece como um **cartão compacto**, só com o que importa no dia a dia:
- **Horário** em destaque, nome, tipo, duração e custo; nos restaurantes, refeição, faixa de preço e estilo; e a **anotação**, só para leitura.
- Atalhos: **🧭** para navegar até o lugar (ou **📍** em laranja quando ele está sem posição no mapa), **✎** para editar, e **↑ ↓** para mudar a ordem.
- Nos passeios com atrações aparecem a etiqueta **🎟️ atrações · km** (que abre os Detalhes), o checklist **⭐ Quero ver** e as **alternativas** com "Usar".

**Tocar no cartão (ou no ✎) abre o modal de edição** com nome, dia, horário, duração, custo, tipo, campos de restaurante e anotação, além de 📍 marcar no mapa (o modal fecha, você toca no mapa e ele reabre), 🎟️ atrações, 🔍 detalhes, ⇄ alternativa, 📚 salvar no repositório, ⏸ desativar e remover. As opções de almoço/jantar usam o mesmo modal. Fecha com **✓ Concluir**, ✕, **Esc** ou tocando fora.

### Meus restaurantes (repositório)
Uma lista de restaurantes que vale para **todas as viagens**, agrupada por **cidade**, para não precisar recadastrar.
- Na tela inicial, toque em **🍽️ Meus restaurantes**. A página tem busca (nome, cidade, estilo), **＋ Restaurante** (nome, cidade, preço por pessoa, faixa, estilo, endereço com 🔎, link e anotação) e **⤓ Importar de uma viagem**, que traz todos os restaurantes de uma viagem para a cidade do destino. Reimportar não duplica: os que já existem são atualizados.
- **Na viagem:** em Almoço/Jantar, use **📚 Do repositório**. Os restaurantes da cidade do destino aparecem primeiro. Marque quantos quiser e eles entram como opções da refeição. Os que já estão naquela refeição aparecem desativados.
- **Salvar no repositório:** na edição de um restaurante da viagem há **📚 Salvar no repositório** (ou **Atualizar**, se ele já veio de lá). A cidade usada é a do destino da viagem.
- O restaurante adicionado à viagem é uma **cópia**: mudar o preço numa viagem não altera o repositório, e excluir do repositório não apaga das viagens.

### Mala
Aba **🧳 Mala** na viagem, com um checklist montado pelo **tipo de viagem**.
- O **básico** (documentos, roupas, higiene, saúde, eletrônicos, acessórios) está sempre incluído. Marque os tipos que combinam: 🏖️ Praia, ❄️ Frio, 🏙️ Cidade, 🥾 Natureza/trilha, 💼 Trabalho, 🌎 Internacional, 🚗 Viagem de carro, 🧸 Com crianças, ⛺ Camping. Dá para combinar vários, e os itens repetidos aparecem uma vez só.
- **Viagem de carro** já vem marcada quando há aluguel de carro, e **Internacional** quando a moeda não é real.
- As **quantidades de roupa** seguem o número de dias (camisetas × 5, roupas íntimas × 6…), até 7 mudas em viagens longas.
- Marque o que já está na mala (contador e barra de progresso), **adicione itens seus** na categoria que quiser e toque em ✕ para ocultar o que não precisa (**Mostrar ocultos** traz de volta).
- **↺ Desmarcar tudo** serve para conferir a mala na volta.

### Modo "Hoje" (durante a viagem)
Nos dias da viagem, o Roteiro já abre no **dia de hoje** com um cartão de destaque:
- **Próxima parada**, com horário, duração e o tempo de deslocamento até lá.
- **🧭 Ir com Google Maps** (e **Waze** nos trechos de carro): abre a navegação já no modo do trecho (a pé, bike ou carro).
- **✓ Feito**: marca a parada como concluída e passa para a próxima. A lista do dia mostra o que já foi feito.
- **Gasto hoje × previsto do dia**, com atalho para lançar um gasto.

### Previsão do tempo
Cada dia mostra ícone, máxima/mínima e chance de chuva (quando passa de 10%) para o local do hotel daquela noite (ou o destino). Aparece no cartão Hoje, no topo do dia, nos cartões da visão geral e no Resumo.
- Vem do **Open-Meteo**: grátis e sem cadastro. O navegador consulta direto, sem passar pelo servidor.
- A previsão cobre até **16 dias à frente**. Dias mais distantes ficam sem previsão até a data chegar perto.
- Fica guardada no aparelho por 3 horas (uma consulta por local).

**Hora a hora:** no topo de cada dia (dentro dos 16 dias de previsão) aparece um resumo como **"🌧️ Chuva provável 14h–17h (até 80%)"**.
- Toque nele para abrir a **faixa hora a hora**: ícone, temperatura e chance de chuva de cada hora. As horas com chuva (chance ≥ 50% ou ≥ 0,5 mm) ficam em azul, e as horas com passeio marcado têm um traço amarelo embaixo. No dia de hoje, a faixa já abre na hora atual. O app lembra se você deixou a faixa aberta.
- Se um passeio com horário cai numa janela de chuva, aparece um aviso: "⚠️ Praia do Gunga (13h–16h) — chuva prevista 14h–17h". Passeios sem duração contam como 1 hora, e restaurantes não geram aviso.
- No cartão **Hoje**, aparece a chuva prevista para o resto do dia.

### Resumo: Passeios e Restaurantes
No Resumo há três abas: **Custos** (o resumo de antes), **Passeios** e **Restaurantes**.
- **Passeios:** todos os passeios do roteiro por dia, com horário, duração, custo e atrações ⭐. No topo, a quantidade, as horas totais e o custo previsto.
- **Restaurantes:** só os que **entraram no roteiro** (as opções escolhidas de almoço/jantar e os restaurantes adicionados direto em um dia), com refeição, faixa de preço, estilo e custo. No topo, o total e a média por pessoa por refeição.
- Nessas duas abas o **mapa mostra só esses lugares**, numerados como na lista e sem rotas, para dar destaque.
- **Ver no dia** leva para o dia do lugar no Roteiro. A aba escolhida fica lembrada.

### Como chegar em cada parada (trecho a trecho)
Entre uma parada e outra, na visão do dia, há um seletor **Como chegar**: **Auto**, 🚶 A pé, 🚲 Bike, 🚗 Carro (alugado, nos dias com carro, ou carro/app) e 🚐 Táxi/traslado.
- **Auto** segue a regra do dia: carro alugado entre a retirada e a devolução, traslado de/para o aeroporto, e o "Deslocamento" da viagem nos dias sem carro.
- Escolher outro modo vale só para aquele trecho (fica destacado). A rota, o tempo, o mapa e os km mudam na hora. **Trechos a pé ou de bike não entram no combustível do carro.**
- Também dá para escolher o modo da volta ao hotel e da ida até a retirada ou a devolução do carro.

### Rotas sem estourar a cota
- Cada trecho é consultado **uma vez** e fica guardado no aparelho. Abrir o app, trocar de aba ou de pacote não consulta de novo. O app só consulta quando as paradas do dia mudam.
- As consultas novas esperam 1,5 s depois da última edição (várias mudanças seguidas viram uma só) e saem uma por vez.
- **🔁 Rotas automáticas** (aba Roteiro): desligue para só consultar quando tocar em **Calcular rotas (N dias)**. As rotas já salvas continuam aparecendo.
- Se o OpenRouteService esgotar a cota, o app usa o **OSRM público da FOSSGIS** (grátis, sem chave). Se os dois falharem, mostra a estimativa em linha reta. A estimativa não fica salva, e "Calcular rotas" tenta de novo.

### Modo km
O botão **📏 Modo km** no Roteiro mostra a distância entre cada etapa do dia:
- na lista, a distância de cada trecho em destaque e o **odômetro** (km acumulados) em cada parada;
- no mapa do dia, um rótulo de km no meio de cada trecho;
- na visão de todos os dias, as etapas com os km entre elas.

A escolha fica salva no aparelho.

### Quilometragem por tipo de trecho
Cada trecho do dia tem um tipo, mostrado na lista do dia e no Resumo:

| Tipo | Quando |
|---|---|
| ✈️ Avião | Voos (distância entre os aeroportos) |
| 🚗 Carro alugado | Trechos depois da retirada e antes da devolução |
| 🚐 Táxi/traslado | Trechos de/para aeroporto sem o carro (ex.: aeroporto → locadora) |
| 🚶 A pé / 🚲 bike | Demais trechos, conforme o modo escolhido no Roteiro |

O Resumo mostra o total geral, os km de avião e os km por terra separados. **Só os km de carro alugado (mais os km fora do roteiro) entram no combustível.**

No mapa, os botões **Avião / Carro / A pé-bike** mostram ou escondem cada tipo de rota. Cada tipo tem um traço próprio: avião tracejado escuro, carro contínuo, traslado tracejado, a pé pontilhado.

### Carro alugado
O cadastro segue o formato do voucher das locadoras:
- **Retirada e devolução:** data/hora e endereço (aeroporto, loja). Há um botão para devolver no mesmo local.
- **Retiro logo após desembarcar:** a rota do dia da chegada vai aeroporto → locadora (traslado) → resto do dia de carro. Sem endereço de retirada, a locadora é considerada no próprio aeroporto.
- **Devolvo e sigo direto para o aeroporto:** no dia da volta, a devolução é a última parada antes do embarque (locadora → aeroporto = traslado). Desmarcado, a devolução acontece no horário informado e o restante do dia é sem carro.
- As duas opções vêm marcadas automaticamente quando a retirada ou a devolução cai no mesmo dia de um voo, e você pode mudar.
- **Valores da reserva:**
  - nº de diárias (calculado pelas datas, com 1 h de tolerância) × valor da diária;
  - pacote de proteção por dia (ex.: "Pacote Completo");
  - adicionais de valor único ou por diária (ex.: limpeza, cadeirinha, condutor adicional);
  - **taxa de aluguel em %** sobre a soma de tudo, como os 15% das locadoras;
  - franquia de km por dia e valor do km excedente.
- **Gastos durante a viagem:** consumo (km/l), preço do litro, estacionamento por dia, pedágios e km fora do roteiro.

Exemplo, com os valores de um voucher real:
- 7 × R$ 81,95 = R$ 573,65
- \+ 7 × R$ 78,02 = R$ 546,14
- \+ limpeza = R$ 49,95
- \+ taxa de 15% = R$ 175,46
- **Total: R$ 1.345,20**

Nos dias com carro:
- os trechos com o carro em mãos são calculados de carro; os trechos até a locadora e depois da devolução contam como traslado;
- o combustível é estimado por km ÷ consumo × preço do litro;
- o transporte local diário não é cobrado.

**Cada km entra uma vez só no combustível:** km das rotas do roteiro + km fora do roteiro. Use "km fora do roteiro" apenas para trajetos que *não* estão cadastrados como lugares.

### Como os custos são calculados
- **Previsto:**
  - voos, hospedagem e aluguel do carro (valores das reservas);
  - alimentação por dia;
  - transporte local por dia (só nos dias sem carro);
  - custos dos lugares do roteiro;
  - combustível, estacionamento e pedágios;
  - orçamento de compras.
- **Gasto:** voos, hospedagem e aluguel do carro contam como já pagos. O restante vem dos lançamentos da aba Gastos.

Outros recursos:
- Seletor de tema (automático, claro ou escuro): no ícone do topo de qualquer tela ou em Configuração. A escolha fica salva no aparelho.
- Botão de olho no login para mostrar a senha enquanto digita.
- Funciona sem internet. Você pode lançar gastos no meio do passeio, e eles sincronizam quando a conexão volta.
- Tem tema escuro automático.
- Permite exportar e importar backup.

---

## Serviços usados (todos gratuitos, sem cartão)

| Serviço | Para quê | Precisa de conta? |
|---|---|---|
| Vercel (Hobby) | Hospedar o site e as funções | Sim (grátis) |
| OpenStreetMap (Nominatim/Photon) | Buscar endereços e lugares pelo nome | Não |
| OpenStreetMap | Imagens do mapa | Não |
| OpenRouteService | Rotas reais a pé, de carro e de bicicleta (2.000/dia) | Sim (grátis), **opcional** |
| Open-Meteo | Previsão do tempo por dia (até 16 dias) | Não |
| OSRM da FOSSGIS (routing.openstreetmap.de) | Rotas de reserva quando o ORS falha ou não está configurado (uso leve, 1 consulta/s) | Não |
| Supabase | Sincronizar computador ↔ celular | Sim (grátis), **opcional** |

Só a senha (`APP_PASSWORD`) é obrigatória.
- **Sem o OpenRouteService:** as rotas vêm do OSRM público da FOSSGIS. Se ele também falhar, as distâncias são estimadas em linha reta, com uma correção de ~30–40%.
- **Sem o Supabase:** os dados ficam só no navegador onde você os criou.

---

## Passo a passo do deploy

### 1. Coloque o código no GitHub
1. Crie uma conta em <https://github.com> (se ainda não tiver).
2. Crie um repositório **privado** (ex.: `meu-roteiro`).
3. Na página do repositório vazio, clique em **"uploading an existing file"** e arraste todo o conteúdo da pasta `roteiro/`.

### 2. Publique na Vercel
1. Entre em <https://vercel.com> com sua conta do GitHub.
2. Clique em **Add New → Project**, escolha o repositório e clique em **Import**.
3. Em *Framework Preset*, escolha **Other**. Deixe *Build Command* e *Output Directory* vazios.
4. Em **Environment Variables**, cadastre `APP_PASSWORD` com uma senha forte.
5. Clique em **Deploy**. Você recebe um endereço `https://seu-projeto.vercel.app`.

Sempre que adicionar ou alterar uma variável, faça um novo deploy: aba **Deployments**, menu **⋯** do último deploy e depois **Redeploy**.

### 3. (Opcional) Rotas reais – OpenRouteService
1. Cadastre-se em <https://openrouteservice.org/dev/#/signup>.
2. No painel, crie um token (plano *Standard*, gratuito).
3. Cadastre a variável `ORS_API_KEY` na Vercel.
4. (Opcional) `ROUTE_PROVIDER`: `osrm` usa só o OSRM (pula o ORS), `ors` usa só o ORS e `estimate` não consulta nenhum serviço. Vazio = ORS → OSRM → estimativa.

### 4. (Opcional) Sincronizar entre aparelhos – Supabase
1. Crie um projeto gratuito em <https://supabase.com>.
2. Abra **SQL Editor → New query**, cole o conteúdo de `supabase.sql` e clique em **Run**.
3. Em **Project Settings → API Keys** (ou **Data API**), copie:
   - a **URL do projeto** e cadastre como `SUPABASE_URL`;
   - a chave **secret** (ou *service_role*) e cadastre como `SUPABASE_SERVICE_KEY`.
     - Essa chave fica só no servidor.
4. Faça o redeploy. Na primeira vez que abrir o app, o que já estiver no navegador é enviado para a nuvem.

> O plano gratuito do Supabase pausa projetos parados por 7 dias. O arquivo `vercel.json` já agenda uma chamada diária que mantém o projeto ativo.

### 5. (Opcional) E-mail para a busca de endereços
A política do OpenStreetMap pede que aplicações se identifiquem. Cadastre seu e-mail em `GEOCODER_EMAIL`. Funciona sem ele, mas é uma boa prática.

### 6. Instale no celular
- **Android (Chrome):** abra o endereço, toque no menu **⋮** e depois em **Instalar app** (ou *Adicionar à tela inicial*).
- **iPhone (Safari):** abra o endereço, toque em **Compartilhar** e depois em **Adicionar à Tela de Início**.

---

## Testar no seu computador

É preciso ter o Node.js 20 ou superior. Não é necessário rodar `npm install`.

```bash
cp .env.example .env        # preencha pelo menos APP_PASSWORD
node dev-server.mjs         # abre em http://localhost:3000
```

---

## Fluxo de uso sugerido

**Antes da viagem**
1. Crie a viagem com o destino e as datas.
2. Em **Reservas**:
   - preencha o orçamento diário (alimentação e transporte);
   - cadastre os voos e as hospedagens. Em cada hotel, use 🔎 *Buscar endereço* ou 📍 *Marcar no mapa*;
   - cadastre o carro alugado.
3. Em **Roteiro**, toque em **＋ Lugar** para cada restaurante ou passeio:
   - busque pelo nome ou marque no mapa;
   - escolha o dia e o custo previsto.
4. Ajuste a ordem com ↑↓ e confira as distâncias de cada dia.

**Durante a viagem**
1. Abra **Gastos**. O app já abre no dia de hoje.
2. Digite o valor, toque na categoria e dê Enter. Leva uns 3 segundos.
3. Acompanhe no **Resumo** quanto já foi e quanto falta.

---

## Estrutura do projeto

```
index.html            página única do app
css/app.css           estilos (claro/escuro, celular/desktop)
js/app.js             telas e interações
js/util.js            regras: dias, carro, custos previsto × gasto
js/store.js           salvar/carregar (nuvem + navegador + offline)
js/api.js             chamadas às funções do servidor
js/map.js             mapa (Leaflet) e "marcar no mapa"
api/geocode.js        busca de endereços (OpenStreetMap)
api/route.js          rotas: OpenRouteService → OSRM (FOSSGIS) → estimativa
api/data.js           Supabase (salvar/carregar)
api/keepalive.js      evita a pausa do Supabase
api/status.js         valida a senha e lista recursos ativos
vendor/leaflet/       biblioteca do mapa
sw.js, manifest       PWA (instalação e uso offline)
dev-server.mjs        servidor local para testes
supabase.sql          tabela do banco
```

## Limitações desta versão
- Uma única moeda por viagem (sem conversão automática).
- A busca de endereços do OpenStreetMap é boa para endereços e pontos turísticos conhecidos, mas encontra menos restaurantes pequenos que o Google. Nesses casos, use *Marcar no mapa*.
- Se você editar a mesma viagem em dois aparelhos ao mesmo tempo, a última gravação vence.

## Ideias para próximas versões
- Converter moedas automaticamente nos gastos.
- Mostrar o gasto por pessoa e quem pagou (dividir a conta).
- Anexar a foto do comprovante a cada gasto.
- Trazer de volta, como opções, o Google Places e a IA.

## Planos, comparar e Modo Viajar

- **Plano × viagem definitiva**: ao criar, escolha "Plano" para viagens em estudo. Planos não aparecem em *Minhas viagens* nem no destaque; ficam na aba **Planos** da tela inicial. Pelo menu ⋯ (ou em Reservas → Gerenciar viagem) dá para tornar um plano definitivo, e vice-versa.
- **Comparar viagens** (`#/comparar`): escolha de 2 a 4 viagens ou planos e veja lado a lado o previsto (total, por pessoa, por dia), custos por categoria, km de avião/terra/carro, dias e passeios. O menor valor de cada linha fica em verde e o maior em vermelho.
- **Modo Viajar**: cada viagem tem dois modos no topo. *Planejar* (Roteiro, Reservas, Resumo) e *Viajar* (Hoje, Gastos, Malas), com cor própria. Durante a viagem ela já abre em **Hoje**: próxima parada, chuva, gasto do dia e atalhos.
- **Malas por pessoa**: cada pessoa tem uma ou mais malas (de mão, despachada, mochila, outra), cada uma com sua checklist. Os itens se dividem sozinhos (documentos, eletrônicos e remédios na mala de mão/mochila, roupas na despachada); ⇄ troca um item de mala. A mala antiga vira a "Mala" da 1ª pessoa, com o que já estava marcado.
- **Gastos com pessoas**: em cada gasto, *quem pagou* e *dividir entre*. A visão **Divisão** mostra quanto cada um pagou, a parte de cada um e o acerto com o menor número de pagamentos. Reservas não entram na divisão.
- **Planilha de gastos**: tabela editável direto na célula (Enter desce uma linha), com filtros por dia, categoria, pagamento e pessoa, busca, ordenação, total e exportação **CSV** (abre no Excel e no Google Planilhas).
- Dados novos na viagem: `plan`, `people`, `bags`, `packing.assign`; nos gastos, `payer` e `split`. Tudo entra no sincronismo entre aparelhos.

## Multidestino

- Em **Planejar → Reservas**, toque em *"Vai passar por mais de uma cidade? Ativar multidestino"*. A viagem mantém as datas gerais (início e fim) e ganha uma lista de destinos, cada um com **data de chegada e de saída**. No dia da troca vale a cidade nova (é onde se dorme).
- Ao adicionar um destino, as datas do último são divididas ao meio; depois é só ajustar. O app avisa dias sem destino, destinos sobrepostos e datas fora da viagem.
- Cada destino é localizado no mapa. Ele serve de referência para a previsão do tempo (quando o dia não tem hotel), para as buscas de lugares, atrações, hotéis e carro daquele dia, e para a cidade dos restaurantes em *Meus restaurantes*.
- O roteiro mostra os dias agrupados por cidade, e o dia de troca aparece como "A → B". O título da viagem vira a rota (ex.: Barreirinhas → Atins → Jericoacoara). O Resumo ganha a tabela **Por destino** (noites, passeios, hospedagem e dia a dia).
- Removendo destinos até sobrar um, a viagem volta a ter um destino só.
- Dados: `t.dests = [{id, name, from, to, lat, lng}]`; `t.destination` e `t.center` continuam preenchidos (rota e 1º destino), para compatibilidade.

## Opções de hospedagem

- Em cada hospedagem (Planejar → Reservas), **"＋ Outra opção para este período"** cadastra outros hotéis para as mesmas datas: nome, preço total, link, endereço, horários e observação.
- A lista mostra a escolhida, o valor por noite e a diferença de preço de cada opção. Um toque numa opção a escolhe: preço, mapa, rotas e total do pacote mudam na hora, e a que estava escolhida vira opção. O aviso tem **Desfazer**.
- O período (datas, previsão de chegada e transfers) é da estadia e não muda ao trocar de hotel.
- As opções são localizadas no mapa em segundo plano, perto do destino daquele período.
- Os pacotes continuam valendo: copiar um pacote leva as opções junto. Use pacotes para trocar tudo de uma vez (voos + hotéis + carro) e as opções para comparar hotéis de um período.
- Dados: `stay.alts = [{id, name, price, url, address, lat, lng, checkinTime, checkoutTime, note}]`.

## Atrações opcionais e taxas

- **Passeio opcional**: no modal do passeio, marque **Opcional** ("talvez eu faça"). Ele continua no roteiro e no mapa, com a etiqueta "opcional" e o preço como "+R$ x", mas o custo fica fora do previsto e aparece à parte como **+ R$ x** no Resumo (total previsto, linha de passeios e aba Passeios).
- **Taxas** (Planejar → Reservas): taxa ambiental, de preservação, de turismo ou entrada de parque, com valor fixo ou por pessoa, data, site para pagar e observação. Marque **paga** com um toque. Elas valem para a viagem toda (qualquer pacote) e entram no Resumo, na linha "Taxas ambientais e de preservação", que mostra quanto falta pagar.
- **Dia anterior / próximo dia**: botões no fim da página de cada dia (Roteiro e Hoje).
- Trocar de aba ou de página sempre volta ao topo.
- Dados: passeio `optional: true`; `t.fees = [{id, name, kind, amount, perPerson, date, paid, url, note}]`.

## Translados entre passeios

- No seletor "como chegar" de cada trecho do dia há a opção **⛵ Barco** (também nas atrações de um passeio). Barco não tem rota de rua: o mapa desenha uma linha azul direta sobre a água e o tempo é estimado por uma velocidade média de 25 km/h, com 15% de desvio na distância. Aparece a camada "Barco" no mapa quando há algum trecho de barco.
- Cada trecho tem o botão **＋ R$** para colocar o valor fixo do translado (barco, táxi, van…), por pessoa ou total, com observação. O valor fica fora do custo dos passeios: entra no dia e no Resumo, na linha **"⛴️ Translados entre passeios"**.
- Nos gastos há a categoria **Translado**, para comparar o gasto real com o previsto.
- Dados: lugar `arriveBy: 'boat'`, `arrivePrice`, `arrivePP`, `arriveNote`; outros pontos (hotel, retirada…) em `trip.legCost["data:dono"] = {price, pp, note}`.

## Documento para IA

- Em **Planejar → Resumo**, o botão **"🤖 Documento da viagem para IA"** gera um documento com duas partes, que você escolhe:
  - **Plano**: visão geral, custos previstos (com opcionais à parte), pacotes, voos, hospedagens e suas opções, carro, taxas, premissas do dia a dia e o roteiro dia a dia (horários, custos, como chegar, translados, atrações e refeições).
  - **Viagem**: previsto × gasto por categoria, gastos por dia, por categoria e forma de pagamento, todos os lançamentos, divisão entre pessoas e malas.
- No topo vai uma instrução curta para a IA; no fim, a lista de **dados faltando ou estimados** (passeios sem custo, dias vazios, hotéis sem preço…), para a IA saber o que é estimativa.
- Saídas: **Copiar texto** (colar direto numa conversa), **Baixar .md** e **Salvar PDF** (pela impressão do navegador). Para IA, o texto/.md é melhor: as tabelas chegam inteiras.
- Código em `js/report.js` (`tripReport` gera o Markdown; `reportHtml` monta a página para o PDF).

## Opções de hospedagem em modal

- O cartão da hospedagem mostra só um botão: "＋ Comparar com outra opção" ou "🏨 3 opções · até R$ x a menos". A lista, a escolha, a edição e a exclusão ficam num modal. Escolher uma opção fecha o modal, e o aviso tem **Desfazer**.

## Check-in no horário

- No dia da chegada, sem transfer, o hotel entra no roteiro no horário da **chegada prevista** (ou, sem ela, do check-in), entre os passeios. Ex.: voo 9h45, carro 10h30, hotel 11h ("deixar as malas"), passeios à tarde. No fim do dia aparece "volta para a hospedagem". Sem horário, ou com chegada depois do último passeio, o hotel fica só no fim do dia, como antes.


## Café da manhã

- Na hospedagem (Editar hospedagem e nas opções) há **☕ Café da manhã incluso**. Nos dias em que você acorda num hotel **sem** café, aparece a refeição **Café da manhã**, com opções e repositório como almoço e jantar; o previsto usa a opção escolhida, a média das opções ou o orçamento **Café da manhã por pessoa** (Reservas → Orçamento diário). Com café incluso, o dia mostra "Incluso no hotel". No 1º dia (chegando) não há café a planejar.


## Tábua de marés

- Para viagem de praia/mar: em Reservas, **🌊 Tábua de marés nos dias** (já vem ligada se a mala tem o tipo "Praia"). Cada dia (Roteiro e Hoje) mostra os horários de maré alta e baixa com a altura, e uma curva do dia com os seus passeios em destaque.
- Fonte: API marinha do Open-Meteo (`sea_level_height_msl`, grátis, sem chave, direto do navegador), cache de 6 h no aparelho, até 16 dias à frente. É previsão de modelo: boa para planejar passeios na maré baixa, não serve para navegação.
- O cartão da hospedagem ganhou um rodapé de uma linha: opções à esquerda (com a economia possível) e o link da reserva à direita.
- Código em `js/tides.js`.

## Trajeto do transfer

- Em cada transfer (chegada, saída e troca de hotel), **"🚏 Trajeto"** cadastra o **ponto de partida** e o **ponto de chegada** (terminal, porto, rodoviária, com busca no mapa) e o **meio do trecho principal** (táxi/van, barco/lancha, carro/app, ônibus).
- No dia, o caminho vira: hotel A → 🚏 partida (saída no horário do transfer) → trecho principal (ex.: ⛵ barco) → 🚏 chegada → hotel B (deixar as malas) → passeios. Ex.: Salvador → Morro de São Paulo de catamarã.
- Valores: o transfer tem o seu valor; o deslocamento de cada trecho (táxi até o terminal, do porto até a pousada…) vai no **"＋ R$" do trecho** no roteiro do dia e entra em "Translados entre passeios".
- Trecho automático "a pé/bike" com mais de 10 km em linha reta passa a ser carro/app (dá para trocar no trecho).
- Em "Editar hospedagem" o transfer aparece como um resumo de uma linha por sentido (🛬 chegada / 🛫 saída: valor · horário · via …); os campos ficam no modal **Configurar transfer**. "Marcar no mapa" fecha o modal e o reabre depois.
- Dados: `transfer{In|Out}{From|To}{Address,Lat,Lng}` e `transfer{In|Out}By` na hospedagem dona do transfer.

## Versões de um plano

- Em viagens que são **plano**, o modo Planejar mostra a barra **🧪 Versões**. "＋ Criar versão" copia o planejamento atual: a viagem original vira "Original" e você passa a editar a cópia.
- Cada versão é uma cópia inteira do planejamento: datas, destinos, voos, hotéis e opções, carro, pacotes, roteiro, translados, taxas e orçamentos. Os números na barra trocam de versão com um toque (com **Desfazer**); o modal lista todas com previsto, dias e datas, marca a mais barata e permite renomear, duplicar e excluir.
- **⚖️ Comparar versões** abre a comparação lado a lado, com cada versão como uma coluna (também dá para misturar com outras viagens).
- Quando o plano vira **viagem definitiva**, vale a versão em uso; a barra some. Em Reservas → Gerenciar viagem aparece "Versão em uso" e **Escolher outra versão** (com confirmação), se quiser voltar atrás.
- Nome, status, gastos lançados, pessoas e malas são da viagem e não mudam entre versões. O documento para IA informa a versão em uso.
- Dados: `t.versions = [{id, name, at, data}]` e `t.versionId`; a versão em uso fica "ao vivo" na viagem (`data: null`) e as outras guardam a foto em `data`. Código em `js/versions.js`.

