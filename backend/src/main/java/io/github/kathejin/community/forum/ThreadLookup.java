package io.github.kathejin.community.forum;

import static io.github.kathejin.community.authorization.Scope.handle;
import io.github.kathejin.community.authorization.Scope;
import java.security.Principal;
import java.util.Map;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

@Service
@Profile("postgres")
class ThreadLookup {
    private final JdbcTemplate db;
    ThreadLookup(JdbcTemplate db) { this.db=db; }

    Map<String,Object> visiblePost(long id,long post,Principal actor) {
        return db.queryForList("""
            select t.id,t.title,t.body,t.author,t.board_id,t.version,t.pinned,t.locked,t.created_at,
                   b.writable,b.moderatable,b.name as board_name
            from post t join board_access(?,?) b on b.id=t.board_id where t.community_id=? and t.id=?
            and not t.hidden and not t.deleted
            """,id,handle(actor),id,post).stream().findFirst().orElseThrow(Scope::missing);
    }
}
