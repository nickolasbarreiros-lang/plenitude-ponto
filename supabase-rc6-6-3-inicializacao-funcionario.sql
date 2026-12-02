-- RC6.6.3 complemento: inicializacao de novos funcionarios.
-- Executar somente apos a instalacao candidata, inicialmente em homologacao.
BEGIN;
DO $patch$
DECLARE s text; t text; needle text := 'if (select count(distinct dia_semana) from public.jornadas where funcionario_id=p_funcionario)<>7 then raise exception ''Cadastre sete dias legados antes de atribuir''; end if;';
BEGIN
 s:=pg_get_functiondef('public.rc66_atribuir_modelo(uuid,uuid,date)'::regprocedure);
 t:=replace(s,needle,$replacement$
 perform 1 from public.funcionarios where id=p_funcionario and empresa_id=emp for update;
 if not exists(select 1 from public.rc663_funcionarios_legados where funcionario_id=p_funcionario)
 and not exists(select 1 from public.atribuicoes_modelo_jornada where funcionario_id=p_funcionario)
 and not exists(select 1 from public.jornadas where funcionario_id=p_funcionario)
 then
   insert into public.jornadas(empresa_id,funcionario_id,dia_semana,entrada,inicio_intervalo,fim_intervalo,saida,ativo)
   select emp,p_funcionario,d::smallint,null,null,null,null,true from generate_series(1,7) d;
 end if;
 if (select count(distinct dia_semana) from public.jornadas where funcionario_id=p_funcionario)<>7 then raise exception 'Jornada inicial incompleta; revisar cadastro'; end if;
 $replacement$);
 IF t=s THEN RAISE EXCEPTION 'Definicao da RPC divergente; complemento cancelado'; END IF;
 EXECUTE t;
END $patch$;
NOTIFY pgrst,'reload schema';
COMMIT;
