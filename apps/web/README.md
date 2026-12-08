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

## Identificação e simulação ao vivo

No frontend, clique em **Iniciar câmera e análise ao vivo** e permita o acesso à câmera. O modelo zero-shot é baixado do Hugging Face na primeira inicialização e roda localmente no navegador; os quadros da câmera não são enviados ao backend. Clique em **Parar câmera** para encerrar a análise.

O classificador compara cada quadro com descrições de motor CC com escovas, motor de indução, motor de passo e objetos que não são motores. Ele é pré-treinado e não usa o treinamento da API MFI. O resultado serve como reconhecimento geral, não identifica marca/modelo comercial e pode errar em motores fora de seu domínio de treino.

O padrão conceitual correspondente aparece sobre o vídeo ao vivo, centralizado no retículo. O classificador retorna uma categoria, sem caixa de localização ou geometria para ancorar o overlay ao contorno do motor. Também não há dados eletromagnéticos para calcular um campo físico por unidade; a ilustração não tem escala nem representa teslas. A câmera requer HTTPS em dispositivos móveis (localhost é permitido no próprio computador).
