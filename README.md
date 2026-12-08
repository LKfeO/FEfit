# FEfit — web app de treino pro iPhone

App de ficha de treino que roda no Safari e fica na tela de início como se fosse um app. Funciona offline.

- Menu ☰ com os treinos da semana
- Campo de kg e reps por série, já preenchido com o último treino
- Aviso de "suba a carga" quando bater o topo da faixa
- Reloginho em cada exercício: histórico com datas e gráfico (carga máx, volume, reps)
- Página de progressão do cardio: plano com a semana atual destacada e gráfico dos seus minutos/km
- Botão **Trocar ficha** no rodapé do menu: guarda várias fichas (Fase 1 e Fase 2 já vêm prontas)
- Importa ficha nova em `.json` ou `.html` sem perder o histórico
- Botão **✎ Editar** no topo de cada treino: muda nome, séries, reps, ordem, adiciona e remove exercícios
- **Exportar ficha (HTML)** em Configurações: tabela legível, que também pode ser importada de volta
- **Instruções para a IA**: texto pronto para o Claude (ou outra IA) montar a ficha no formato certo
- Backup e restauração

## Publicar no GitHub Pages

1. Crie uma conta em github.com.
2. Clique em **+** → **New repository**. Nome: `treino`. Deixe **Public** e clique em **Create repository**.
3. Na página do repositório, clique em **uploading an existing file** e arraste todos os arquivos desta pasta (não a pasta em si). Clique em **Commit changes**.
4. Vá em **Settings** → **Pages**. Em *Source* escolha **Deploy from a branch**, branch **main**, pasta **/ (root)** e salve.
5. Espere 1–2 minutos. O endereço será `https://SEU-USUARIO.github.io/treino/`.

## Instalar no iPhone

1. Abra o endereço no **Safari**.
2. Toque em **Compartilhar** → **Adicionar à Tela de Início**.
3. Abra pelo ícone. Toque em **Carregar Fase 1** (ou importe outro arquivo).
4. Para mudar de fase: menu ☰ → **Trocar ficha** no rodapé.

Os registros ficam salvos só no iPhone. Use **Configurações → Exportar backup** de vez em quando.

## Atualizar o app

Suba os arquivos novos no mesmo repositório. Se mudar `app.js` ou `style.css`, aumente também o número da versão em `CACHE` no `sw.js` (ex.: `treino-v2` → `treino-v3`) para o iPhone baixar a versão nova (feche e abra o app duas vezes).

## Formato da ficha (.json)

```json
{
  "programa": "Fase 2 — Hipertrofia",
  "inicio": "2027-03-01",
  "treinos": [
    {
      "id": "upper-a",
      "dia": 1,
      "titulo": "Segunda — Upper A",
      "subtitulo": "Ênfase em força",
      "notas": "Texto opcional no fim do treino",
      "exercicios": [
        { "id": "supino-maquina", "nome": "Supino máquina", "tipo": "carga", "series": 3, "reps": "6–8", "rir": "1–2", "descanso": "3 min", "nota": "opcional" },
        { "id": "prancha", "nome": "Prancha", "tipo": "tempo", "series": 2, "reps": "30–45 s" },
        { "id": "cardio-segunda", "nome": "Esteira", "tipo": "cardio", "metas": [ { "de": 1, "ate": 4, "valor": "15 min" }, { "de": 5, "valor": "20 min" } ] },
        { "id": "mobilidade", "nome": "Mobilidade", "tipo": "check" }
      ]
    }
  ],
  "cardio_progressao": {
    "colunas": ["Semanas", "Terça", "Quinta"],
    "linhas": [ { "de": 1, "ate": 2, "valores": ["1–2", "15 min", "30 min"] }, { "de": 3, "valores": ["3+", "20 min", "35 min"] } ],
    "nota": "opcional"
  }
}
```

- `tipo`: `carga` (kg × reps), `tempo` (segundos), `cardio` (min, km, km/h, inclinação, FC) ou `check` (só marcar feito).
- `id` do exercício é o que liga o histórico. Mesmo `id` em fichas diferentes = mesmo gráfico.
- `dia`: 0 = domingo, 1 = segunda … 6 = sábado. O app abre no treino do dia.
- `inicio` é opcional; sem ele, a semana 1 começa no dia da importação.
- Também aceita `.html` com o JSON dentro de `<script type="application/json" id="treino">…</script>`.
