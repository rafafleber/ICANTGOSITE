# Auditoria técnica — ICANT v3.0.0

## Correção estrutural

A versão anterior dependia de funções serverless e de `GITHUB_TOKEN` nas variáveis da Vercel. Essa dependência foi removida.

A versão 3.0.0 é estática e usa a API de conteúdo do GitHub diretamente no navegador do administrador. A loja possui fallback para `data/store.json`, portanto não exibe erro de variável ausente.

## Verificações executadas

- Sintaxe de `assets/js/github-browser.js` com `node --check`.
- Sintaxe de `assets/js/site.js` com `node --check`.
- Sintaxe de `assets/js/admin.js` com `node --check`.
- Validação de JSON de `data/store.json`.
- Validação estrutural dos documentos HTML.
- Teste simulado da API GitHub: autenticação, leitura, gravação, upload, exclusão e histórico.
- Teste da criptografia local do token: salvar, desbloquear com PIN correto e rejeitar PIN incorreto.
- Busca por credenciais ou variáveis antigas.
- Verificação de arquivos vazios e referências obsoletas.

## Resultado

Os testes automatizados locais passaram. Um deploy real e uma gravação real no repositório dependem do token fine-grained do proprietário, que deliberadamente não está incluído no pacote.

## Limitações documentadas

- Não há gateway de cartão.
- Não há banco transacional de pedidos/clientes.
- Upload pelo painel limitado a 10 MB por arquivo.
- A rota `/adm/` é protegida por autorização GitHub, mas uma rota estática não pode ser fisicamente invisível na internet.
