# RC6.6.3 — Encerramento da migração

Data: 02/12/2026. Base oficial: main / RC6.6.3.

## Evidências de produção
- Instalador consolidado: `supabase-rc6-6-3-instalacao-consolidada.sql`, blob Git `423b9b3b94ca723162c2f4be56d909391eefdf9b`. Execução com COMMIT e código 0.
- Backup pré-migração: `Plenitude_RC6.6.2_PreMigracao.backup`, 1118044 bytes; pg_restore para NUL retornou 0. Restauração integral com dados reais não testada.
- Baselines antes/depois: Compare-Object sem diferenças, conforme captura do operador. Escopo limitado às consultas executadas.
- Publicação main: commit de mesclagem `c2536848c73a1d2515cc173479c7080bd0c11f44`. Navegador confirmou RC6.6.3 e menu Jornada.
- Atribuição real do modelo 5X2 à matrícula 0002, vigência 16/12/2026, status Programada; referência legada de 16/10/2026 mantida. Horários preenchidos somavam 42h; reabrir modelo para confirmar persistência.
- Separação do seletor de consulta e botão de criação confirmada visualmente.

## Regras de manutenção
- Não reaplicar instalador na produção já migrada. Preservar jornadas legadas, competências fechadas, saldos e marcações.
- Consultar jornada por data efetiva; semana domingo a sábado. Alterações futuras somente pelas RPCs autorizadas.
- Manter backups e ambientes de teste; não copiar configuração de homologação para main. Testar novas mudanças em branch e ambiente separados.
- Não inserir marcações fictícias na produção para testar.

## Verificações operacionais ainda abertas
- Confirmar horários persistidos do modelo 5X2.
- Conferir próxima marcação real por matrícula/PIN e progressão do ciclo, sem criar marcações artificiais.
- Conferir relatório e impressão do espelho mensal.
- Conferir transição efetiva em 16/12 e semana mista; 41h12 é resultado do cenário fictício homologado, não previsão universal da produção.
- Verificar mensagem atualizada do console após publicação/cache.

Migração concluída; acompanhamento operacional permanece aberto. Não representa certificação de todos os cenários nem teste de restauração integral.
