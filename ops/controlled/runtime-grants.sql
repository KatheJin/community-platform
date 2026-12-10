-- Executed as the database owner after Flyway. All role grants commit together.
\set ON_ERROR_STOP on
BEGIN;
SELECT pg_advisory_xact_lock(62618012);
SELECT EXISTS (SELECT FROM pg_roles WHERE rolname='forum_runtime') AS exists \gset
\if :exists
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='forum_runtime' AND rolcanlogin
        AND NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls OR rolinherit)
        AND shobj_description(oid,'pg_authid')='CommunityPlatform controlled runtime')
        OR EXISTS (SELECT FROM pg_auth_members WHERE member='forum_runtime'::regrole)
    THEN RAISE EXCEPTION 'Unexpected runtime role, inspect the isolated cluster'; END IF;
END $$;
\else
CREATE ROLE forum_runtime LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
COMMENT ON ROLE forum_runtime IS 'CommunityPlatform controlled runtime';
\endif
ALTER ROLE forum_runtime PASSWORD :'verifier';
SET LOCAL ROLE forum_app;
REVOKE CREATE,TEMPORARY ON DATABASE portfolio_demo FROM PUBLIC;
GRANT CONNECT ON DATABASE portfolio_demo TO forum_runtime;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO forum_runtime;

-- Only trusted trigger invocations update quotas, search queues and generated notifications.
-- The trigger functions belong to the migration owner; relation names resolve in its schema.
ALTER FUNCTION track_usage() SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp;
ALTER FUNCTION transfer_usage() SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp;
ALTER FUNCTION queue_search_post() SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp;
ALTER FUNCTION notify_reply() SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp;
ALTER FUNCTION notify_intent() SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp;
ALTER FUNCTION notify_base_role() SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp;
ALTER FUNCTION notify_case() SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp;
ALTER FUNCTION notify_owner() SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp;
ALTER FUNCTION notify_delegation() SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp;
REVOKE EXECUTE ON FUNCTION track_usage(),transfer_usage(),queue_search_post(),
    change_usage(text,text,bigint,bigint),rebuild_search(text),
    notify_reply(),notify_intent(),notify_base_role(),notify_case(),notify_owner(),notify_delegation()
    FROM PUBLIC,forum_runtime;

GRANT SELECT ON account,community,board,post,reply,membership,community_role,role_assignment,
    moderator_duty,membership_intent,moderation_case,notification,audit_event,bookmark,
    search_model,search_chunk,search_job TO forum_runtime;
GRANT INSERT(handle,password_hash), UPDATE(password_hash,credential_version,bio,bio_visible) ON account TO forum_runtime;
GRANT INSERT(name,private,owner_handle), UPDATE(owner_handle) ON community TO forum_runtime;
GRANT INSERT(community_id,name,private) ON board TO forum_runtime;
GRANT INSERT(community_id,board_id,author,title,body,tags), UPDATE(title,body,version,deleted,pinned,locked,hidden)
    ON post TO forum_runtime;
GRANT INSERT(community_id,post_id,parent_id,author,body), UPDATE(hidden) ON reply TO forum_runtime;
GRANT INSERT, DELETE, UPDATE(role) ON membership TO forum_runtime;
GRANT INSERT, DELETE, UPDATE(name,board_id,capability) ON community_role TO forum_runtime;
GRANT INSERT, DELETE ON role_assignment,moderator_duty,bookmark TO forum_runtime;
GRANT INSERT(community_id,kind,issuer,recipient), UPDATE(state) ON membership_intent TO forum_runtime;
GRANT INSERT(community_id,board_id,post_id,reply_id,reporter,author,evidence,reason,evidence_hash),
    UPDATE(status,reviewer,rationale,appeal,second_reviewer,resolution) ON moderation_case TO forum_runtime;
GRANT INSERT(community_id,actor,action,target) ON audit_event TO forum_runtime;
GRANT UPDATE(read_at) ON notification TO forum_runtime;
COMMIT;
