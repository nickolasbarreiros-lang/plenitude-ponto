-- RC6.6.3 complemento administrativo; testar em homologacao antes de producao.
BEGIN;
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
NOTIFY pgrst,'reload schema';
COMMIT;
