-- Complementos RC6.6.3. Executar após instalação candidata, somente em homologação inicialmente.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='120s';
-- RC6.6.3 complemento administrativo; testar em homologacao antes de producao.

CREATE OR REPLACE FUNCTION public.rc663_jornada_admin(p_funcionario uuid,p_data date DEFAULT NULL)
RETURNS SETOF public.jornadas
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $rpc$
DECLARE emp uuid; referencia date;
BEGIN
 emp:=public.rc66_empresa_admin();
 IF NOT EXISTS (SELECT 1 FROM public.funcionarios f WHERE f.id=p_funcionario AND f.empresa_id=emp) THEN
  RAISE EXCEPTION 'Funcionario nao encontrado';
 END IF;
 SELECT coalesce(p_data,(now() AT TIME ZONE coalesce(e.timezone,'America/Sao_Paulo'))::date)
 INTO referencia FROM public.empresas e WHERE e.id=emp;
 RETURN QUERY SELECT j.* FROM generate_series(0,6) AS d(n)
 CROSS JOIN LATERAL public.rc663_jornada_na_data(p_funcionario,referencia-extract(dow from referencia)::int+d.n) j
 ORDER BY j.dia_semana;
END $rpc$;
REVOKE ALL ON FUNCTION public.rc663_jornada_admin(uuid,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rc663_jornada_admin(uuid,date) TO authenticated;



-- RC6.6.3: consulta da propria jornada por usuario autenticado.

CREATE OR REPLACE FUNCTION public.rc663_jornada_propria(p_data date DEFAULT NULL)
RETURNS SETOF public.jornadas
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $rpc$
DECLARE fid uuid; referencia date;
BEGIN
 SELECT f.id,coalesce(p_data,(now() AT TIME ZONE coalesce(e.timezone,'America/Sao_Paulo'))::date)
 INTO STRICT fid,referencia
 FROM public.funcionarios f JOIN public.empresas e ON e.id=f.empresa_id
 JOIN public.perfis p ON p.id=auth.uid() AND p.empresa_id=f.empresa_id
 WHERE f.auth_user_id=auth.uid() AND f.ativo=true AND p.papel='funcionario' AND p.ativo=true;
 RETURN QUERY SELECT j.* FROM generate_series(0,6) d(n)
 CROSS JOIN LATERAL public.rc663_jornada_na_data(fid,referencia-extract(dow from referencia)::int+d.n) j
 ORDER BY j.dia_semana;
END $rpc$;
REVOKE ALL ON FUNCTION public.rc663_jornada_propria(date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rc663_jornada_propria(date) TO authenticated;



-- RC6.6.3 complemento: inicializacao de novos funcionarios.
-- Executar somente apos a instalacao candidata, inicialmente em homologacao.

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
