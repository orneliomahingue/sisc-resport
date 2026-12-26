# Relatório SISC — Lepra

Painel (Quasar) e gerador de relatório Word com os **casos novos de lepra** registados no SISC (DHIS2):

- Casos novos **Multibacilares (MB)**: crianças, adultos, mulheres e homens
- Casos novos **Paucibacilares (PB)**: crianças, adultos, mulheres e homens
- Casos novos com **grau 2 de deformidade (GD2)**: crianças, adultos, mulheres e homens

Tem selecção de anos e província, tabelas e gráficos dinâmicos, exportação CSV e um **relatório descritivo em Word (.docx)** dirigido à Direcção Nacional de Saúde Pública.

## Arquitectura

```
Navegador (Quasar, src/)  ──/api──►  Backend Node (server/)  ──Basic Auth──►  SISC (DHIS2, API analytics)
                                         ▲
                                credenciais.env (só no servidor)
```

- `server/dhis2.js`: consultas à API de analytics do DHIS2 (agregadas por ano × província × classificação × sexo × deformidade × idade).
- `server/relatorio.js`: geração do documento Word.
- `server/app.js`: rotas `/api/meta`, `/api/dados`, `/api/relatorio` (montadas no `quasar dev` por um plugin Vite em `quasar.config.js`).
- `server/index.js`: servidor de produção (API + `dist/spa`).
- `src/lib/lepra.js`: definições e agregação, **partilhadas** pelo painel e pelo relatório.
- `src/lib/graficos.js`: gráficos ECharts (também usados para gerar as imagens do Word).

As credenciais nunca chegam ao navegador. O `credenciais.env` está no `.gitignore`.

## Executar

```bash
npm install
npm run dev        # ou: quasar dev — a API corre dentro do próprio servidor de desenvolvimento
```

Produção (um único processo):

```bash
npm run build
npm start          # http://127.0.0.1:3001  (HOST=0.0.0.0 para expor na rede; PORT para mudar a porta)
```

## Definições usadas

| Conceito | Regra |
|---|---|
| Caso novo | "Tipo de caso de lepra" = Caso novo (exclui recaídas e retratamentos) |
| MB / PB | Campo "Classificação" |
| Criança / Adulto | < 15 anos / ≥ 15 anos (OMS) |
| GD2 | "Deformidade Máxima – Antes" = 2 (no diagnóstico) |
| Ano | Data do evento de admissão |

**Fonte de dados:** o SISC tem dois programas, "Registo de Lepra" (eventos, 2015–2021) e "Registro de Lepra [TRK]" (tracker, 2015 até hoje). Os eventos foram migrados para o tracker, por isso o modo **Automático** usa o tracker. O modo "Ambos (soma)" duplica casos e existe só para comparação.

> Nota: alguns *program indicators* já existentes no SISC definem criança como `idade <= 15` e adulto como `idade >= 15`, o que conta duas vezes os doentes de 15 anos. Esta aplicação usa a regra OMS (< 15) e por isso os valores podem diferir ligeiramente desses indicadores.
"# sisc-resport" 
