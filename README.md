# Fólio • Engenharia mecânica

[Abrir a biblioteca](https://diego08av.github.io/folio-mecanica/)

No Chrome do Android, use Instalar aplicativo ou Adicionar à tela inicial. No Safari do iPhone, abra Compartilhar e escolha Adicionar à Tela de Início. No PC, abra o link no navegador. O servidor local e o APK 0.5 são independentes desta edição web. Os dados pessoais de cada instalação ficam naquele navegador. Não há sincronização de histórico, notas ou perfis.

## Acervo

O coletor procura artigos em português na SciELO (Matéria e Soldagem & Inspeção) e em inglês no Europe PMC com PDFs do arquivo aberto do PubMed Central. A busca inclui uma consulta dedicada às afiliações brasileiras no Europe PMC. A seleção por título, idioma, instituição e licença é automática. A cobertura é parcial. O ano, o periódico e a instituição de pesquisa podem diferir do país de publicação.

A edição diária tenta atualizar às 05h27 de Brasília. O horário efetivo depende da fila do GitHub Actions. O processamento inclui até dois novos trabalhos internacionais por execução. Abra o leitor para atualizar, ou toque na seta de atualização. A tela também verifica o índice a cada meia hora em primeiro plano. Uma busca pode não encontrar novos trabalhos. A agenda pode ser desativada pelo GitHub após 60 dias sem atividade no repositório. Para reativar, abra Actions → Biblioteca diária → Enable workflow.

Os PDFs abrem sob demanda. O navegador tenta guardar os oito PDFs recentes e a interface para uso offline, sujeitos ao espaço disponível. Para manter uma cópia permanente, use Baixar PDF. O catálogo inicial permanece disponível. A edição rotativa retira as adições mais antigas ao se aproximar de 560 MB. Leituras removidas deixam de estar disponíveis na biblioteca online.

## Créditos

Os artigos científicos têm licença [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Cada ficha identifica autores, título, fonte, DOI e tradução. Os demais materiais têm suas próprias licenças indicadas no leitor. Consulte site/THIRD-PARTY-NOTICES.txt. PDF.js da Mozilla, sob Apache 2.0, é distribuído com a licença em site/PDFJS-LICENSE.txt.

As novas traduções automáticas, sem revisão dos autores, são adaptações de leitura. Usam OPUS-MT de Jörg Tiedemann e Santhosh Thottingal, distribuído pelo projeto Argos Translate (en_pt 1.9). As páginas em português podem conter erros técnicos, especialmente em texto extraído de tabelas, colunas, fórmulas ou símbolos. Referências e inscrições em figuras podem permanecer no original. No PDF bilíngue cada tradução vem antes da página original correspondente. Confira a edição original antes de citar ou aplicar resultados.

## Operação

O fluxo está em .github/workflows/daily.yml. O código de coleta e tradução usa PyMuPDF e está disponível sob AGPL-3.0-or-later. Para executar em ambiente isolado, use Python 3.12, instale requirements.txt e execute collect.py fetch, publish.py e check.py na raiz. O leitor estático é servido a partir de site/. A restauração automática recupera edições anteriores pelo site publicado e cache. A publicação depende da validação de todos os arquivos.
