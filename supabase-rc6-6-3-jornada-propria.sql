-- RC6.6.3: consulta da propria jornada por usuario autenticado.
BEGIN;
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
NOTIFY pgrst,'reload schema';
COMMIT;
