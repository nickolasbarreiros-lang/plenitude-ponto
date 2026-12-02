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

## Encerramento da implantação — 02/12/2026
- Instalador consolidado executado em ambiente de teste e produção, com COMMIT e código de saída 0 informados pelo operador.
- Quatro períodos de baseline fictícia preservados; comparação dos arquivos de baseline de produção antes/depois sem diferenças exibidas.
- Backup pré-migração: Plenitude_RC6.6.2_PreMigracao.backup, 1.118.044 bytes; leitura por pg_restore -f NUL com saída 0. Isso não equivale a restauração integral.
- Testes consolidados: semana antiga 2640 min, transição fictícia 2472 min, nova semana 2520 min; cancelamento, substituição futura, proteção de competência e permissões verificados.
- Interface de produção identificada como RC6.6.3; atribuição 5X2 programada para 16/12/2026, referência legada mantida.
- Espelho individual compacto A4 aprovado visualmente; espelho coletivo com um funcionário aprovado visualmente. Paginação com vários funcionários não comprovada.
- Ordenação de funcionários ativos antes dos inativos confirmada pelo operador.
- RC6.6.3 é a base de desenvolvimento em produção. As pendências anteriores ficam superadas somente quando expressamente verificadas acima.

## Acompanhamento residual
- Backup pós-migração concluído em 02/12/2026: Plenitude_RC6.6.3_PosMigracao.backup. Operador confirmou código 0 tanto no pg_dump quanto no pg_restore -f NUL. Restauração real não executada.
- Conferir vigência efetiva em 16/12/2026; previsão já observada no relatório de dezembro.
- Restauração integral com dados reais, ciclo completo matrícula/PIN e paginação coletiva com vários funcionários não comprovados neste registro.

## Status final
Implantação RC6.6.3 encerrada em 02/12/2026, com acompanhamento residual documentado.
