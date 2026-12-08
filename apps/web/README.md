# MFI — Identificação de motores pela câmera

A interface usa a câmera para capturar e identificar um motor. Não oferece escolha de perfil nem upload de fotos.

## Executar no Windows PowerShell

A partir da raiz do repositório, use Node.js 20.19 ou superior na série 20, ou Node.js 22.12 ou superior:

```powershell
Set-Location .\apps\web
npm.cmd ci
npm.cmd run dev -- --host 127.0.0.1
```

Abra a URL local mostrada pelo Vite e permita o acesso à câmera.

## Verificar a compilação

Na pasta `apps/web`, execute:

```powershell
npm.cmd run build
```

Esse comando verifica os tipos TypeScript e gera a versão estática em `dist/`.

## Identificar pela câmera

Em outro PowerShell, na raiz do repositório, inicie a API. O exemplo usa o checkpoint sintético gerado na etapa 4.1:

```powershell
Set-Location .\ComputerVisionPython
.\.venv\Scripts\python.exe -m alembic upgrade head
$env:MFI_CHECKPOINT = (Resolve-Path .\models\demo-v1\best.pt).Path
.\.venv\Scripts\python.exe -m uvicorn mfi_cv.api:app --host 127.0.0.1 --port 8000
```

No frontend, clique em **Abrir câmera**, centralize o motor no retículo e clique em **Capturar e analisar**. A captura é reduzida para no máximo 1280 pixels no maior lado e enviada como JPEG. A API recebe uma imagem estática por chamada.

Após a previsão, a interface sobrepõe padrões ilustrativos distintos diretamente à foto capturada para as classes `motor_cc`, `motor_inducao` e `motor_passo`. O retículo ajuda a centralizar o motor para alinhar a ilustração. Como a API retorna uma classe, sem caixa de localização, geometria ou parâmetros eletromagnéticos do motor, as linhas aparecem na região central e representam apenas um padrão conceitual por classe. Duas fotos classificadas na mesma classe ainda terão o mesmo padrão. A visualização não tem escala e não representa uma leitura em teslas: a câmera classifica o motor, mas não mede seu campo magnético.

O resultado mostra o estado da identificação, candidatos e, se o catálogo tiver o ID identificado, seus dados técnicos. Em caso de falha, reabra a câmera e faça uma nova captura.

O Vite encaminha `/predict`, `/motors` e `/health` para `https://mfi-a5su.onrender.com` em desenvolvimento. Para usar uma API local, defina `$env:MFI_API_TARGET = 'http://127.0.0.1:8000'` antes de iniciar o Vite. Em produção, `vercel.json` encaminha esses mesmos caminhos para o Render sem expor chamadas cross-origin ao navegador. A câmera precisa de HTTPS em dispositivos móveis (localhost é permitido no próprio computador).

Depois do deploy, abra `/health` no domínio da aplicação para conferir se a API está alcançável através do rewrite. O retorno deve ser `status: "ok"`, com `classifier_ready` e `catalog_ready` como `true`; caso contrário, confira o checkpoint `MFI_CHECKPOINT` e a conexão com o banco na API hospedada.
