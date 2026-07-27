# ICANT — GitHub + Vercel sem ENV

Construtor visual da loja ICANT feito em HTML, CSS e JavaScript puro. A loja é hospedada pela Vercel e o conteúdo é salvo diretamente no repositório GitHub pelo navegador do administrador.

## Arquitetura

- Hospedagem: Vercel estática.
- Persistência: `data/store.json` e `assets/uploads/` no GitHub.
- Autorização administrativa: token fine-grained informado dentro de `/adm/`.
- Conta autorizada: `rafaleber`.
- Repositório configurado: `rafaleber/icantstr`.
- Branch configurada: `main`.
- Dependências npm: nenhuma.
- Variáveis da Vercel: nenhuma.

## Publicação

Envie o conteúdo desta pasta para a raiz do repositório. Não envie a pasta externa como uma subpasta.

Estrutura correta:

```text
index.html
adm/
assets/
data/
vercel.json
package.json
```

Depois que a Vercel concluir o deploy:

```text
Loja:  https://icantstr.vercel.app/
Painel: https://icantstr.vercel.app/adm/
```

## Primeiro acesso ao painel

Crie um token fine-grained no GitHub com acesso somente ao repositório `icantstr` e permissão `Contents: Read and write`. Cole o token no painel.

O painel consulta a API do GitHub e bloqueia qualquer token cuja conta autenticada não seja `rafaleber`. O token não é incluído em commits. Existem duas opções:

1. Sessão temporária: o token fica no `sessionStorage` até fechar a aba.
2. Lembrar neste computador: o token é criptografado com AES-GCM usando um PIN definido pelo administrador.

## Fluxo de edição

O projeto mantém dois estados dentro de `data/store.json`:

- `draft`: rascunho editado no painel.
- `published`: versão visível aos clientes.

**Salvar** grava o rascunho no GitHub. **Publicar loja** copia o rascunho para a versão publicada e cria um commit. O histórico do GitHub funciona como versionamento e rollback.

## Recursos funcionais

### Identidade e editor visual

- Logo oficial ICANT preservada.
- Rotação 360° configurável.
- Nome, slogan, logo e tamanhos desktop/mobile.
- Cores globais, cabeçalho, barra promocional, benefícios e rodapé.
- Tipografia, largura, arredondamento e tamanho base.
- Modo Pro com CSS personalizado.
- Controle global de animações.
- Editor com prévia desktop, tablet e celular.
- Reordenação por arrastar, duplicação, ativação e exclusão de blocos.
- Blocos: hero, grade de produtos, mídia + texto, texto editorial, categorias, newsletter, faixa animada, contador de drop, galeria, outfit e espaçamento.

### Catálogo

- Produtos ilimitados pelo modelo de dados.
- Até 10 mídias por produto.
- Imagens e vídeos na galeria imersiva.
- Nome, marca, SKU automático ou manual, categoria, drop e coleção.
- Preço, preço PIX, preço antigo, custo e estoque.
- Cores, tamanhos, público, selo, descrição e pré-venda.
- Lançamento, mais vendido, destaque, visibilidade e rascunho.
- Peso, embalagem e campos SEO.
- Busca, favoritos e carrinho.

### Comercial

- Drops com período, banner, descrição e status.
- Cupons percentuais ou de valor fixo.
- Pedido mínimo e validade do cupom.
- Aplicação real do desconto no carrinho.
- Checkout por WhatsApp ou e-mail.
- Frete e chave PIX configuráveis.

### Conteúdo

- Categorias editáveis.
- Biblioteca de imagens e vídeos salva no GitHub.
- Páginas institucionais editáveis.
- Menu, benefícios, contatos, SEO, manutenção e rodapé.
- Backup JSON e restauração.
- Histórico de commits para restaurar versões.
- PWA e tela offline.

## Limites reais

Este pacote não inventa um banco de dados onde não existe. Pedidos, contas de clientes, pagamento automático por cartão, sincronização de estoque transacional, chat em tempo real, analytics privados e recuperação de senha exigem um serviço de backend. Nesta versão independente, o checkout gera o pedido por WhatsApp ou e-mail.

O upload direto pelo painel está limitado a 10 MB por arquivo para evitar travamentos e crescimento excessivo do repositório. Para vídeos pesados, use uma URL externa ou comprima antes de enviar.

## Segurança

- Nenhum token vem no ZIP.
- Nenhum token é salvo em `data/store.json`.
- O painel exige autenticação GitHub da conta `rafaleber`.
- O token pode ser restrito apenas ao repositório `icantstr`.
- O painel usa `noindex` e não possui link público na loja.
- A Content Security Policy limita scripts e conexões.
- Não existem scripts de terceiros.

## Validação local

```bash
npm run check
```

O comando valida a sintaxe dos três arquivos JavaScript principais sem instalar pacotes.
