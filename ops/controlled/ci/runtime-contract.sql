\set ON_ERROR_STOP on
DO $$
DECLARE r name := 'forum_runtime';
BEGIN
    IF NOT EXISTS (SELECT FROM pg_stat_activity WHERE datname=current_database() AND usename=r)
       OR EXISTS (SELECT FROM pg_stat_activity WHERE datname=current_database() AND usename='forum_app')
       OR has_schema_privilege(r,'public','CREATE') OR has_database_privilege(r,current_database(),'TEMP')
       OR pg_has_role(r,'forum_app','MEMBER')
       OR has_table_privilege(r,'flyway_schema_history','UPDATE')
       OR has_table_privilege(r,'resource_usage','UPDATE')
       OR has_table_privilege(r,'trusted_steward','INSERT')
       OR has_table_privilege(r,'protected_community','DELETE')
       OR has_table_privilege(r,'platform_event','INSERT')
       OR has_table_privilege(r,'search_job','INSERT')
       OR has_table_privilege(r,'audit_event','DELETE')
       OR has_column_privilege(r,'account','suspended','UPDATE')
       OR has_function_privilege(r,'change_usage(text,text,bigint,bigint)','EXECUTE')
       OR has_function_privilege(r,'rebuild_search(text)','EXECUTE')
       OR NOT has_column_privilege(r,'account','password_hash','UPDATE')
    THEN RAISE EXCEPTION 'Runtime privilege or connection contract failed'; END IF;
END $$;
