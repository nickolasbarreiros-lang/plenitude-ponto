# RC6.6.3 — Registro de homologação

## Resultados observados
- Instalação candidata e complementos SQL concluídos em homologação.
- Consulta administrativa e individual: 7 dias, 2640 minutos históricos.
- Permissões EXECUTE verificadas; chamada administrativa por funcionário rejeitada, causa específica não registrada.
- Novo funcionário: 7 dias inicializados, 1 atribuição, segunda-feira 504 minutos.
- JSON histórico idêntico à baseline RC6.6.2 em outubro, novembro e semana 23–29/11/2026, com dados fictícios.
- Interface local: login, criação de modelos, agendamento, cancelamento, reagendamento e substituição futura; painel mantém 44h antes de 16/12.
- Relatório novembro: 184h previstas, zero trabalhadas, saldo -184h, 25 pendências.
- Exportação ZIP realizada; restauração integral não testada.
- Entrada e início de almoço registrados; retorno antecipado bloqueado pelo intervalo de 30 minutos.

## Pendências obrigatórias
- Retorno após 30 minutos, saída, conferência no painel e confirmação do fluxo matrícula/PIN.
- Retestar modo de edição, datas, ordem semanal e barra de progresso após atualizar arquivos locais.
- Revisar instalador definitivo contra a definição candidata efetivamente testada; executar em homologação antes de produção.
- Atualizar backup e baseline de produção, verificar recuperação e plano de reversão.
- Preservar configuração Supabase da main: nunca publicar a configuração de homologação.
- Não publicar sem autorização e validação final.

## Escopo
Homologação usa dados fictícios; não comprova todos os cenários de produção. Alterações de interface posteriores aos testes ainda não foram verificadas no navegador.
