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

O detector OWL-ViT procura motores CC com escovas, de indução e de passo nos quadros e retorna a categoria e uma caixa delimitadora. Ele é pré-treinado e não usa o treinamento da API MFI. O resultado serve como reconhecimento geral, não identifica marca/modelo comercial e pode errar em motores fora de seu domínio de treino.

O detector fornece a caixa de posição do motor; o overlay de linhas curvas e brilho se move e escala com essa caixa, sem desenhar uma moldura retangular na tela. A caixa ainda não é uma segmentação precisa do contorno. Também não há dados eletromagnéticos para calcular um campo físico por unidade; a ilustração não tem escala nem representa teslas. O modelo é maior e a primeira carga pode demorar. A câmera requer HTTPS em dispositivos móveis (localhost é permitido no próprio computador).
