package io.github.kathejin.community.forum;

import static io.github.kathejin.community.authorization.Scope.*;
import io.github.kathejin.community.authorization.Scope;
import java.security.Principal;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

@Profile("postgres")
@Service
public class CaseContent {
    public record Target(long board,String author,String evidence) {}
    private final Discussion discussion;
    private final JdbcTemplate db;

    public CaseContent(Discussion discussion,JdbcTemplate db) {
        this.discussion=discussion;
        this.db=db;
    }

    public Target capture(long tenant,long post,Long reply,Principal actor) {
        var row=discussion.visiblePost(tenant,post,actor);
        long board=(long)row.get("board_id");
        if (reply==null) return new Target(board,(String)row.get("author"),row.get("title")+"\n"+row.get("body"));
        return db.query("""
                select author,body from reply where community_id=? and post_id=? and id=? and not hidden
                """,(rs,n)->new Target(board,rs.getString(1),rs.getString(2)),tenant,post,reply)
                .stream().findFirst().orElseThrow(Scope::missing);
    }

    public void visibility(long tenant,long post,Long reply,boolean hide) {
        int count;
        if (reply==null) {
            count=db.update("""
                update post set hidden=?,version=version+1 where community_id=? and id=? and not deleted and hidden<>?
                """,hide,tenant,post,hide);
        } else {
            count=db.update("""
                update reply r set hidden=? from post p where r.community_id=? and r.post_id=? and r.id=?
                and (p.community_id,p.id)=(r.community_id,r.post_id) and not p.deleted and not p.hidden and r.hidden<>?
                """,hide,tenant,post,reply,hide);
        }
        conflict(count!=1);
    }
}
