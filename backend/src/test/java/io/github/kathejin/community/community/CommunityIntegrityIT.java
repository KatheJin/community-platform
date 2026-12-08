package io.github.kathejin.community.community;

import static org.assertj.core.api.Assertions.*;
import java.security.Principal;
import io.github.kathejin.community.membership.Members;
import java.util.UUID;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:tc:postgresql:16:///integrity_test",
    "spring.datasource.driver-class-name=org.testcontainers.jdbc.ContainerDatabaseDriver",
    "spring.datasource.username=test", "spring.datasource.password=test"
})
@ActiveProfiles("postgres")
class CommunityIntegrityIT {
    @Autowired Communities communities;
    @Autowired Members members;
    @Autowired JdbcTemplate db;
    @Autowired TransactionTemplate tx;

    private Principal account() {
        String handle="u"+UUID.randomUUID().toString().replace("-","").substring(0,20);
        db.update("insert into account(handle,password_hash) values (?,?)",handle,"unusable-test-fixture");
        return () -> handle;
    }

    @Test
    void abortingCreationRollsBackCommunityOwnerAndAuditTogether() {
        var user=account();
        var id=new AtomicLong();
        assertThatThrownBy(()->tx.executeWithoutResult(status->{
            id.set(communities.create(new Communities.Named("Rollback",true),user).get("id"));
            throw new IllegalStateException("abort after owner creation");
        })).isInstanceOf(IllegalStateException.class);
        for (String table : new String[]{"community","membership","audit_event"}) {
            String key=table.equals("community")?"id":"community_id";
            assertThat(db.queryForObject("select count(*) from "+table+" where "+key+"=?",Integer.class,id.get())).isZero();
        }
    }

    @Test
    void databaseRejectsOwnerlessCommitAndCrossCommunityReferences() {
        var owner=account();
        long first=communities.create(new Communities.Named("One",false),owner).get("id");
        long second=communities.create(new Communities.Named("Two",false),owner).get("id");
        long board=communities.board(first,new Communities.Named("Board",true),owner).get("id");
        assertThatThrownBy(()->db.update("delete from membership where community_id=? and handle=?",first,owner.getName()))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(()->db.update("update membership set role='BANNED' where community_id=? and handle=?",first,owner.getName()))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(()->db.update("insert into community_role(community_id,name,board_id,capability) values (?,'Wrong',?,'READ')",second,board))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(()->db.update("insert into post(community_id,board_id,author,title,body) values (?,?,?,'x','y')",second,board,owner.getName()))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void simultaneousJoinsProduceOneMembershipAndOneConflict() throws Exception {
        var owner=account();
        var member=account();
        long id=communities.create(new Communities.Named("Concurrent joins",false),owner).get("id");
        var start=new CyclicBarrier(2);
        Callable<Integer> join=()->{
            start.await(10,TimeUnit.SECONDS);
            try { members.join(id,member); return 200; }
            catch (ResponseStatusException ex) { return ex.getStatusCode().value(); }
        };
        try (var pool=Executors.newFixedThreadPool(2)) {
            var a=pool.submit(join); var b=pool.submit(join);
            assertThat(java.util.List.of(a.get(15,TimeUnit.SECONDS),b.get(15,TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(200,409);
        }
        assertThat(db.queryForObject("select count(*) from membership where community_id=? and handle=?",
                Integer.class,id,member.getName())).isEqualTo(1);
    }
}
