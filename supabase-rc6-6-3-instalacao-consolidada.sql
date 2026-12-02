-- RC6.6.3 candidata permanente: executar SOMENTE em homologacao ate validacao.
BEGIN;

SET LOCAL lock_timeout = '3s';

SET LOCAL statement_timeout = '120s';

DO $preflight$ BEGIN
 IF EXISTS (SELECT 1 FROM public.funcionarios f WHERE f.ativo AND (SELECT count(distinct j.dia_semana) FROM public.jornadas j WHERE j.funcionario_id=f.id)<>7) THEN RAISE EXCEPTION 'Funcionarios ativos com menos de sete dias legados; revisar antes de instalar'; END IF;
 IF EXISTS (SELECT 1 FROM public.atribuicoes_modelo_jornada WHERE vigencia_inicio>=date '2026-12-16') THEN RAISE EXCEPTION 'Atribuicoes preexistentes na nova vigencia; revisar antes de instalar'; END IF;
END $preflight$;
create table public.rc663_limite_vigencia (inicio date not null);

alter table public.rc663_limite_vigencia enable row level security;

revoke all on public.rc663_limite_vigencia from public,anon,authenticated;

insert into public.rc663_limite_vigencia values (date '2026-12-16');

create temporary table rc663_antes on commit drop as
select f.id, public._calcular_banco_horas_json(f.id,date '2026-10-01',date '2026-12-15') as apuracao
from public.funcionarios f;

create or replace function public.rc663_jornada_na_data(p_funcionario uuid,p_data date)
returns setof public.jornadas language plpgsql stable security invoker set search_path=public as $body5$
declare v_modelo uuid; v_dia smallint; r public.jornadas%rowtype;
begin
 v_dia:=extract(isodow from p_data)::smallint;
 select a.modelo_id into v_modelo from public.atribuicoes_modelo_jornada a
 where a.funcionario_id=p_funcionario and a.empresa_id=(select f.empresa_id from public.funcionarios f where f.id=p_funcionario) and a.vigencia_inicio<=p_data and a.vigencia_inicio >= (select inicio from public.rc663_limite_vigencia)
 order by a.vigencia_inicio desc limit 1;
 if v_modelo is null then
  return query select j.* from public.jornadas j where j.funcionario_id=p_funcionario and j.dia_semana=v_dia and j.ativo=true;
  return;
 end if;
 select j.* into r from public.jornadas j where j.funcionario_id=p_funcionario and j.dia_semana=v_dia limit 1;
 if r.id is null then raise exception 'Dia legado inexistente; necessário cadastrar sete dias antes de atribuir modelo'; end if;
 r.funcionario_id:=p_funcionario; r.empresa_id:=(select f.empresa_id from public.funcionarios f where f.id=p_funcionario); r.dia_semana:=v_dia; r.ativo:=true;
 select d.entrada,d.inicio_intervalo,d.fim_intervalo,d.saida into r.entrada,r.inicio_intervalo,r.fim_intervalo,r.saida
 from public.modelos_jornada_dias d where d.modelo_id=v_modelo and d.dia_semana=v_dia;
 if not found then raise exception 'Modelo de jornada incompleto'; end if;
 return next r;
end $body5$;

revoke all on function public.rc663_jornada_na_data(uuid,date) from public,anon,authenticated;

-- Preserva a definição instalada, inclusive correções posteriores de feriados.
do $body7$
declare s text; t text; needle text:='from public.jornadas where funcionario_id=f.id and dia_semana=extract(isodow from d.data)::smallint and ativo=true limit 1';
begin
 select pg_get_functiondef('public._calcular_banco_horas_json(uuid,date,date)'::regprocedure) into s;
 if position('public.rc663_jornada_na_data(f.id,d.data)' in s)>0 then return; end if;
 t:=replace(s,needle,'from public.rc663_jornada_na_data(f.id,d.data) limit 1');
 if t=s then raise exception 'Definição do motor divergente; migração cancelada sem alterações'; end if;
 execute t;
end $body7$;

-- Não sobrescreve jornadas legadas: elas permanecem como referência anterior ao primeiro vínculo.
create or replace function public.rc66_atribuir_modelo(p_funcionario uuid,p_modelo uuid,p_vigencia date default current_date)
returns void language plpgsql security definer set search_path=public as $body8$
declare emp uuid; hoje date;
begin
 emp:=public.rc66_empresa_admin();
 select (clock_timestamp() at time zone coalesce(e.timezone,'America/Sao_Paulo'))::date into hoje from public.empresas e where e.id=emp;
 if p_vigencia is null or p_vigencia<greatest(hoje,(select inicio from public.rc663_limite_vigencia)) then raise exception 'Informe uma vigência de hoje em diante'; end if;
 if not exists(select 1 from public.funcionarios f where f.id=p_funcionario and f.empresa_id=emp and f.ativo=true and coalesce(f.status,'ativo')<>'inativo') then raise exception 'Funcionário ativo não encontrado'; end if;
 if not exists(select 1 from public.modelos_jornada m where m.id=p_modelo and m.empresa_id=emp) then raise exception 'Modelo não encontrado'; end if;
 if exists (select 1 from public.fechamentos_mensais fm where fm.empresa_id=emp and fm.status='fechado' and (fm.ano,fm.mes)>=(extract(year from p_vigencia)::int,extract(month from p_vigencia)::int)) then raise exception 'Competência fechada'; end if;
 if (select count(distinct dia_semana) from public.jornadas where funcionario_id=p_funcionario)<>7 then raise exception 'Cadastre sete dias legados antes de atribuir'; end if;
 if (select count(*) from public.modelos_jornada_dias where modelo_id=p_modelo)<>7 then raise exception 'Modelo incompleto'; end if;
 insert into public.atribuicoes_modelo_jornada(empresa_id,funcionario_id,modelo_id,vigencia_inicio,criado_por)
 values(emp,p_funcionario,p_modelo,p_vigencia,auth.uid())
 on conflict(funcionario_id,vigencia_inicio) do update set modelo_id=excluded.modelo_id,aplicado_em=now(),criado_por=auth.uid() where atribuicoes_modelo_jornada.vigencia_inicio>hoje;
 if not found then raise exception 'Atribuição já vigente não pode ser substituída'; end if;
end $body8$;

revoke all on function public.rc66_atribuir_modelo(uuid,uuid,date) from public,anon;

grant execute on function public.rc66_atribuir_modelo(uuid,uuid,date) to authenticated;

-- Consulta da semana vigente na data local da empresa.
CREATE OR REPLACE FUNCTION public.jornada_funcionario_token(p_token text)
RETURNS SETOF public.jornadas
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $body11$
DECLARE f public.funcionarios%rowtype; hoje date;
BEGIN
 f:=public.funcionario_por_token(p_token);
 SELECT (clock_timestamp() AT TIME ZONE coalesce(e.timezone,'America/Sao_Paulo'))::date
 INTO hoje FROM public.empresas e WHERE e.id=f.empresa_id;
 RETURN QUERY SELECT j.* FROM generate_series(1,7) AS dias(dia)
 CROSS JOIN LATERAL public.rc663_jornada_na_data(f.id, hoje - extract(dow from hoje)::int + (dias.dia % 7)) j
 ORDER BY j.dia_semana;
END $body11$;

-- Teste de equivalência histórica, antes de qualquer agendamento.
do $body12$ begin
 if exists(select 1 from pg_temp.rc663_antes a where a.apuracao is distinct from public._calcular_banco_horas_json(a.id,date '2026-10-01',date '2026-12-15')) then
 raise exception 'FAIL: apuração histórica divergente'; end if;
end $body12$;

CREATE OR REPLACE FUNCTION public.rc663_cancelar_atribuicao(p_funcionario uuid,p_vigencia date)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $cancel$
DECLARE emp uuid; hoje date;
BEGIN
 emp:=public.rc66_empresa_admin();
 SELECT (clock_timestamp() AT TIME ZONE coalesce(timezone,'America/Sao_Paulo'))::date INTO hoje FROM public.empresas WHERE id=emp;
 IF p_vigencia IS NULL OR p_vigencia<=hoje THEN RAISE EXCEPTION 'Somente vigencia futura'; END IF;
 IF EXISTS (SELECT 1 FROM public.fechamentos_mensais fm WHERE fm.empresa_id=emp AND fm.status='fechado' AND (fm.ano,fm.mes)>=(extract(year from p_vigencia)::int,extract(month from p_vigencia)::int)) THEN RAISE EXCEPTION 'Competencia fechada'; END IF;
 DELETE FROM public.atribuicoes_modelo_jornada WHERE empresa_id=emp AND funcionario_id=p_funcionario AND vigencia_inicio=p_vigencia AND vigencia_inicio >= (SELECT inicio FROM public.rc663_limite_vigencia);
 IF NOT FOUND THEN RAISE EXCEPTION 'Atribuicao nao encontrada'; END IF;
END $cancel$;
REVOKE ALL ON FUNCTION public.rc663_cancelar_atribuicao(uuid,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rc663_cancelar_atribuicao(uuid,date) TO authenticated;

-- Preserve legacy rows for employees present at migration, and for later assignments.
CREATE TABLE public.rc663_funcionarios_legados (funcionario_id uuid PRIMARY KEY);
ALTER TABLE public.rc663_funcionarios_legados ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.rc663_funcionarios_legados FROM PUBLIC,anon,authenticated;
INSERT INTO public.rc663_funcionarios_legados SELECT id FROM public.funcionarios;
CREATE FUNCTION public.rc663_proteger_jornada_legada() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $guard$
DECLARE f uuid;
BEGIN
 IF TG_OP <> 'INSERT' THEN
  f:=OLD.funcionario_id;
  IF EXISTS(SELECT 1 FROM public.rc663_funcionarios_legados l WHERE l.funcionario_id=f) OR EXISTS(SELECT 1 FROM public.atribuicoes_modelo_jornada a WHERE a.funcionario_id=f AND a.vigencia_inicio>=date '2026-12-16') THEN
   RAISE EXCEPTION 'Jornada legada protegida; utilize modelos com vigencia';
  END IF;
 END IF;
 IF TG_OP <> 'DELETE' THEN
  f:=NEW.funcionario_id;
  IF EXISTS(SELECT 1 FROM public.rc663_funcionarios_legados l WHERE l.funcionario_id=f) OR EXISTS(SELECT 1 FROM public.atribuicoes_modelo_jornada a WHERE a.funcionario_id=f AND a.vigencia_inicio>=date '2026-12-16') THEN
   RAISE EXCEPTION 'Jornada legada protegida; utilize modelos com vigencia';
  END IF;
  RETURN NEW;
 END IF;
 RETURN OLD;
END $guard$;
REVOKE ALL ON FUNCTION public.rc663_proteger_jornada_legada() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER trg_rc663_proteger_jornada_legada BEFORE INSERT OR UPDATE OR DELETE ON public.jornadas FOR EACH ROW EXECUTE FUNCTION public.rc663_proteger_jornada_legada();
-- Extend export without removing existing keys or changing existing authorization.
DO $export$
DECLARE s text; t text; needle text := $needle$return v_resultado;$needle$;
BEGIN
 s:=pg_get_functiondef('public.exportar_backup_admin(date,date)'::regprocedure);
 t:=replace(s,needle,$replacement$return v_resultado || jsonb_build_object(
 'modelos_jornada',coalesce((select jsonb_agg(to_jsonb(m)) from public.modelos_jornada m where m.empresa_id=v_empresa),'[]'::jsonb),
 'modelos_jornada_dias',coalesce((select jsonb_agg(to_jsonb(d)) from public.modelos_jornada_dias d join public.modelos_jornada m on m.id=d.modelo_id where m.empresa_id=v_empresa),'[]'::jsonb),
 'atribuicoes_modelo_jornada',coalesce((select jsonb_agg(to_jsonb(a)) from public.atribuicoes_modelo_jornada a where a.empresa_id=v_empresa),'[]'::jsonb),
 'rc663_limite_vigencia',(select inicio from public.rc663_limite_vigencia));$replacement$);
 IF t=s THEN RAISE EXCEPTION 'Exportador divergente'; END IF;
 EXECUTE t;
END $export$;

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
 WHERE f.auth_user_id=auth.uid() AND f.ativo=true AND p.papel='funcionario';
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


NOTIFY pgrst, 'reload schema';
COMMIT;
