package io.github.kathejin.community.audit;

import java.security.Principal;
import java.util.List;
import java.util.Map;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("postgres")
public class AuditLog {
    private final JdbcTemplate db;
    public AuditLog(JdbcTemplate db) { this.db = db; }

    @Transactional(propagation=Propagation.MANDATORY)
    public void record(long community, Principal actor, String action, Object target) {
        db.update("insert into audit_event(community_id,actor,action,target) values (?,?,?,?)",
                community,actor.getName(),action,target.toString());
    }

    public List<Map<String,Object>> recent(long community) {
        return db.queryForList("""
                select id,actor,action,target,occurred_at from audit_event
                where community_id=? order by id desc limit 100
                """,community);
    }
}
