\set ON_ERROR_STOP on
DO $$
DECLARE c bigint; b bigint; p bigint; owner text; before_count bigint;
BEGIN
    SELECT min(id) INTO c FROM community;
    SELECT min(id) INTO b FROM board WHERE community_id=c;
    SELECT min(id) INTO p FROM post WHERE community_id=c;
    SELECT owner_handle INTO owner FROM community WHERE id=c;
    IF (SELECT used FROM resource_usage WHERE resource='tenant_posts' AND scope=c::text)<>1000 THEN RAISE EXCEPTION 'wrong tenant count'; END IF;
    UPDATE post SET deleted=true WHERE id=p;
    BEGIN
        INSERT INTO post(community_id,board_id,author,title,body) VALUES(c,b,owner,'No slot','Deleted rows count');
        RAISE EXCEPTION 'post overflow';
    EXCEPTION WHEN SQLSTATE 'P3001' THEN NULL; END;
    BEGIN
        INSERT INTO account(handle,password_hash) VALUES('overflow_guest','!');
        RAISE EXCEPTION 'account overflow';
    EXCEPTION WHEN SQLSTATE 'P3001' THEN NULL; END;
    BEGIN
        INSERT INTO board(community_id,name,private) VALUES(c,'No slot',false);
        RAISE EXCEPTION 'board overflow';
    EXCEPTION WHEN SQLSTATE 'P3001' THEN NULL; END;
    BEGIN
        INSERT INTO community(name,private,owner_handle) VALUES('No slot',false,owner);
        RAISE EXCEPTION 'community overflow';
    EXCEPTION WHEN SQLSTATE 'P3001' THEN NULL; END;
    IF EXISTS(SELECT FROM resource_usage WHERE resource='owned' AND used>2) THEN RAISE EXCEPTION 'ownership overflow'; END IF;
    IF EXISTS(SELECT FROM search_job WHERE post_id IN (SELECT id FROM post WHERE title LIKE 'Capacity discussion %')) THEN RAISE EXCEPTION 'index queue growth'; END IF;
END $$;
