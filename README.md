# MFI — Magnetic Fields Identifier

O MFI é uma aplicação web que usa a câmera para identificar motores elétricos ao vivo, consultar suas características técnicas e exibir uma ilustração conceitual do campo sobre o vídeo.

Durante a câmera ao vivo, um detector zero-shot no navegador localiza o motor e acompanha sua caixa de posição. O overlay se move e muda de tamanho junto com a detecção. A saída ainda não fornece geometria detalhada nem parâmetros físicos para calcular o campo magnético de cada unidade, então o desenho continua conceitual.

## Estado do projeto

- **Visão computacional e API.** O módulo em `ComputerVisionPython/` reúne cadastro de motores, importação e revisão das fotos, exportação do dataset, treinamento, avaliação e inferência. A API FastAPI expõe saúde, classes do checkpoint, previsão, listagem do catálogo e consulta de motor por ID. As verificações de reconhecimento até aqui usaram dados sintéticos. [Guia do módulo](ComputerVisionPython/README.md)
- **Frontend e simulação.** A tela em `apps/web/` usa a câmera e envia quadros à API para inferência contínua; um padrão conceitual aparece sobre a prévia ao vivo. [Guia do frontend](apps/web/README.md)
- **Histórico.** A integração anterior com Unity está registrada no Git. A interface ativa do projeto seguirá a arquitetura web.

## Desenvolvimento

O trabalho continua em microetapas. O roadmap registra o que já foi entregue, os marcos da arquitetura web e os critérios de validação. [Roadmap](docs/ROADMAP.md)
