# Fólio • Engenharia mecânica

[Abrir a biblioteca](https://diego08av.github.io/folio-mecanica/)

No Chrome do Android, use Instalar aplicativo ou Adicionar à tela inicial. No Safari do iPhone, abra Compartilhar e escolha Adicionar à Tela de Início. No PC, abra o link no navegador. O servidor local e o APK 0.5 são independentes desta edição web. O perfil de visitante fica neste navegador. Contas podem optar por sincronização entre aparelhos.

## Sincronizar PC e celular

1. Abra sua conta no aparelho que já tem as leituras. Se a conta for local, escolha **Ativar sincronização**. Como visitante, marque **Sincronizar entre aparelhos** e **Ao criar, copiar minha leitura de visitante** antes de criar a conta. A cópia anterior do visitante é preservada.
2. No outro aparelho, abra o mesmo link, toque no perfil, escolha **Entrar ou criar conta**, mantenha a sincronização marcada e use **Entrar** com os mesmos dados. Use uma senha forte e exclusiva. Nome e senha identificam a biblioteca em conjunto. Não há recuperação.
3. Os marcadores do livro e PDF, as notas, os grifos, os salvos, avaliações, curtidas, dias, tempo e meta são atualizados quando o navegador está aberto. Quando houver conexão, o Fólio tenta enviar alterações em segundos e confere novos dados periodicamente. Para trocar de aparelho imediatamente, use **Sincronizar agora** antes de fechar o primeiro. A conta volta a pedir a senha se a página for recarregada.

As edições offline são conciliadas na reconexão. Para alterações na mesma posição, prevalece o registro mais recente segundo os relógios dos aparelhos. Grifos diferentes são preservados. O tempo acumulado de cada aparelho é somado, inclusive quando ambos ficam lendo simultaneamente. A posição no livro usa o deslocamento por palavras e uma fração de leitura de reserva. O modo de rolagem usa a fração de leitura. O tamanho de fonte e o modo de leitura ficam em cada aparelho.

O navegador cifra o conteúdo com AES-GCM antes do envio a um Cloudflare Worker. O nome e a senha não são transmitidos. O serviço recebe um identificador de acesso derivado das credenciais, o volume de dados e os metadados normais de conexão. A conta é local até ativar a sincronização. O servidor limita o pacote cifrado por biblioteca a cerca de 1,45 MB. Os PDFs não fazem parte do pacote.

**Usar só neste aparelho** interrompe a sincronização neste navegador. **Excluir cópia da nuvem** remove a cópia remota e mantém as cópias locais. Para apagar tudo, exclua a cópia da nuvem primeiro e depois os dados de cada aparelho. Não limpe o navegador com alterações pendentes. Os arquivos exportados não são protegidos pela senha.

A sincronização usa as cotas gratuitas da Cloudflare. Caso atinjam o limite, os dados permanecem no aparelho para outra tentativa. A conta do APK 0.5 e a de localhost não são transferidas automaticamente para a edição web.

## Seu perfil de leitura

O perfil mostra o tempo de leitura e os artigos marcados como lidos. A meta semanal é a meta diária multiplicada por sete e começa na segunda-feira. A sequência conta dias de pelo menos um minuto. As categorias mostram a distribuição de artigos iniciados. Selecione um trecho do livro para grifar e anotar. No celular, toque no ícone de perfil para rever notas e voltar ao trecho.

## Acervo

A aba Cinema reúne dez trabalhos de Galáxia e Intercom. A seção Engenharia mecânica tem uma seleção por área e atualizações diárias. A edição de leitura abre em Livro ou Rolagem. O PDF permanece acessível na barra do leitor. Para desativar a animação de página, abra Aa e desmarque a opção correspondente.


O coletor procura artigos em português na SciELO (Matéria e Soldagem & Inspeção) e em inglês no Europe PMC com PDFs do arquivo aberto do PubMed Central. A busca inclui uma consulta dedicada às afiliações brasileiras no Europe PMC. A seleção por título, idioma, instituição e licença é automática. A cobertura é parcial. O ano, o periódico e a instituição de pesquisa podem diferir do país de publicação.

A edição diária tenta atualizar às 05h27 de Brasília. O horário efetivo depende da fila do GitHub Actions. O processamento inclui até dois novos trabalhos internacionais por execução. Abra o leitor para atualizar, ou toque na seta de atualização. A tela também verifica o índice a cada meia hora em primeiro plano. Uma busca pode não encontrar novos trabalhos. A agenda pode ser desativada pelo GitHub após 60 dias sem atividade no repositório. Para reativar, abra Actions → Biblioteca diária → Enable workflow.

Os PDFs abrem sob demanda. O navegador tenta guardar os oito PDFs recentes e a interface para uso offline, sujeitos ao espaço disponível. Para manter uma cópia permanente, use Baixar PDF. O catálogo inicial permanece disponível. A edição rotativa retira as adições mais antigas ao se aproximar de 710 MB. Leituras removidas deixam de estar disponíveis na biblioteca online.

## Créditos

Os artigos científicos têm licença [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Cada ficha identifica autores, título, fonte, DOI e tradução. Os demais materiais têm suas próprias licenças indicadas no leitor. Consulte site/THIRD-PARTY-NOTICES.txt. PDF.js da Mozilla, sob Apache 2.0, é distribuído com a licença em site/PDFJS-LICENSE.txt.

As novas traduções automáticas, sem revisão dos autores, são adaptações de leitura. Usam OPUS-MT de Jörg Tiedemann e Santhosh Thottingal, distribuído pelo projeto Argos Translate (en_pt 1.9). As páginas em português podem conter erros técnicos, especialmente em texto extraído de tabelas, colunas, fórmulas ou símbolos. Referências e inscrições em figuras podem permanecer no original. No PDF bilíngue cada tradução vem antes da página original correspondente. Confira a edição original antes de citar ou aplicar resultados.

## Operação

O fluxo está em .github/workflows/daily.yml. O código de coleta e tradução usa PyMuPDF e está disponível sob AGPL-3.0-or-later. Para executar em ambiente isolado, use Python 3.12, instale requirements.txt e execute collect.py fetch, publish.py e check.py na raiz. O leitor estático é servido a partir de site/. A restauração automática recupera edições anteriores pelo site publicado e cache. A publicação depende da validação de todos os arquivos.
