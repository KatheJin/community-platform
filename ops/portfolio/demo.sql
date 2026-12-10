BEGIN;
DO $seed$
DECLARE
    hub bigint; room bigint; thread bigint; row record; reply_text text;
BEGIN
    IF current_database()<>'portfolio_demo' THEN RAISE EXCEPTION 'Demo database required'; END IF;
    IF to_regclass('resource_usage') IS NOT NULL THEN RETURN; END IF;
    PERFORM pg_advisory_xact_lock(18412327);
    INSERT INTO account(handle,password_hash) VALUES
      ('demo_curator','{pbkdf2@SpringSecurity_v5_8}'||repeat('00',48)),
      ('demo_reader','{pbkdf2@SpringSecurity_v5_8}'||repeat('00',48)) ON CONFLICT DO NOTHING;
    FOR row IN SELECT * FROM (VALUES
     ('Systems Workshop','Engineering notes','Reading a query plan before adding an index','Compare the rows the planner expects with the rows the query returns. A composite index helps when its leading columns match the filter.','postgres,performance','The buffer counts helped us spot repeated reads.'),
     ('Systems Workshop','Engineering notes','What belongs in a restore rehearsal?','Our checklist starts with an empty verification database. We compare rows and permissions before reconnecting any application.','postgres,reliability','Include the migration history in the comparison.'),
     ('Systems Workshop','Engineering notes','Session boundaries after a password change','Rotate the credential generation and have each signed-in request compare its generation. Another open browser should lose access on its next request.','security,java','Testing with two independent sessions caught a missing check.'),
     ('Systems Workshop','Engineering notes','Compose のプロジェクト名とデータの保存先','開発用のプロジェクト名を変えると別のボリュームが選ばれます。まず接続先とマウント先を照合してから復元手順を試します。','docker,運用','既存の環境を止めずに検証できました。'),
     ('Interface Studio','Design reviews','A compact discussion row for three languages','A topic row needs space for the subject first. Stack the author, reply count and activity time on narrow screens.','design,i18n','Long Japanese titles made a useful mobile fixture.'),
     ('Interface Studio','Design reviews','用键盘完成一条评论','从帖子标题开始，仅用键盘移动到评论框、提交按钮和确认对话框，再检查焦点返回的位置。','design,无障碍','退出确认对话框后，焦点应该回到原来的按钮。'),
     ('Field Notes','Trip planning','Making the last connection from the airport','Check the last departure on each leg. A late train into town is only helpful if there is still a connecting service.','travel,transit','I keep an offline copy of the station map.'),
     ('Field Notes','Trip planning','夜の乗り換えを調べるときのメモ','駅の時刻表だけでなく、ホーム間を歩く時間も予定に入れています。深夜は改札口が一部閉まる駅もあります。','travel,日本語','到着前に地図を保存しておくと安心です。')
    ) AS corpus(community_name,board_name,title,body,tags,comment) LOOP
        SELECT id INTO hub FROM community WHERE owner_handle='demo_curator' AND name=row.community_name;
        IF hub IS NULL THEN
            INSERT INTO community(name,private,owner_handle) VALUES(row.community_name,false,'demo_curator') RETURNING id INTO hub;
            INSERT INTO membership VALUES(hub,'demo_curator','MEMBER'),(hub,'demo_reader','MEMBER');
        END IF;
        SELECT id INTO room FROM board WHERE community_id=hub AND name=row.board_name;
        IF room IS NULL THEN INSERT INTO board(community_id,name,private) VALUES(hub,row.board_name,false) RETURNING id INTO room; END IF;
        IF NOT EXISTS(SELECT 1 FROM post p WHERE p.community_id=hub AND p.board_id=room AND p.title=row.title) THEN
            INSERT INTO post(community_id,board_id,author,title,body,tags) VALUES(hub,room,'demo_curator',row.title,row.body,string_to_array(row.tags,',')) RETURNING id INTO thread;
            INSERT INTO reply(community_id,post_id,author,body) VALUES(hub,thread,'demo_reader',row.comment);
        END IF;
    END LOOP;
END $seed$;
COMMIT;
