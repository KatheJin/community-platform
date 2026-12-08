package io.github.kathejin.community.authorization;

import java.security.Principal;
import java.util.Map;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
@Profile("postgres")
public class Scope {
    private final JdbcTemplate db;
    public Scope(JdbcTemplate db) { this.db = db; }

    public static String handle(Principal p) { return p == null ? null : p.getName(); }
    public static void require(boolean ok) {
        if (!ok) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
    }
    public static ResponseStatusException missing() { return new ResponseStatusException(HttpStatus.NOT_FOUND); }
    public static void conflict(boolean bad) {
        if (bad) throw new ResponseStatusException(HttpStatus.CONFLICT);
    }

    public record Community(long id, String name, boolean restricted, String role) {
        public boolean owner() { return role.equals("OWNER"); }
        public boolean manager() { return owner() || role.equals("ADMINISTRATOR"); }
        public boolean member() { return !role.equals("GUEST"); }
    }

    public Community community(long id, Principal actor, boolean write) {
        if (write) {
            // Acquire before reading membership so waiting commands see completed revocations.
            db.queryForList("select id from community where id=? for update", Long.class, id);
        }
        return db.query("""
                select c.id,c.name,c.private,case when c.owner_handle=? then 'OWNER'
                  else coalesce(m.role,'GUEST') end as role
                from community c left join membership m on m.community_id=c.id and m.handle=?
                where c.id=? and (not c.private or m.handle is not null) and m.role is distinct from 'BANNED'
                """, (rs,n) -> new Community(rs.getLong(1),rs.getString(2),rs.getBoolean(3),rs.getString(4)),
                handle(actor),handle(actor),id).stream().findFirst().orElseThrow(Scope::missing);
    }

    public Map<String,Object> board(long tenant, long board, Principal actor) {
        return db.queryForList("select * from board_access(?,?) where id=?",tenant,handle(actor),board)
                .stream().findFirst().orElseThrow(Scope::missing);
    }

    public void audit(long id, Principal actor, String action, Object target) {
        db.update("insert into audit_event(community_id,actor,action,target) values (?,?,?,?)",
                id,actor.getName(),action,target.toString());
    }
}
