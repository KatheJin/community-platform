package io.github.kathejin.community.membership;

import static io.github.kathejin.community.authorization.Scope.conflict;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("postgres")
public class MembershipWriter {
    private final JdbcTemplate db;
    public MembershipWriter(JdbcTemplate db) { this.db=db; }

    @Transactional(propagation=Propagation.MANDATORY)
    public void add(long community,String handle) {
        int inserted=db.update("""
                insert into membership(community_id,handle,role)
                select ?,handle,'MEMBER' from account where handle=? on conflict do nothing
                """,community,handle);
        conflict(inserted!=1);
    }
}
