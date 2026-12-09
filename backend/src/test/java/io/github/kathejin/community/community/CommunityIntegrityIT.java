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
    @Autowired io.github.kathejin.community.membership.Lifecycle lifecycle;
    @Autowired Communities communities;
    @Autowired Members members;
    @Autowired io.github.kathejin.community.forum.Discussion discussion;

    @Test
    void pagesOnlyVisibleRepliesWithinTheAuthorizedThread() {
        var owner=account();
        long tenant=communities.create(new Communities.Named("Paged fixture",true),owner).get("id");
        long board=db.queryForObject("insert into board(community_id,name,private) values (?,'Room',false) returning id",Long.class,tenant);
        long post=db.queryForObject("insert into post(community_id,board_id,author,title,body) values (?,?,?,'Subject','Body') returning id",
                Long.class,tenant,board,owner.getName());
        db.update("insert into reply(community_id,post_id,author,body,hidden) select ?,?,?, n::text,n=1 from generate_series(1,52) n",
                tenant,post,owner.getName());
        var first=discussion.read(tenant,post,0,owner);
        var last=discussion.read(tenant,post,1,owner);
        assertThat((java.util.List<?>)first.get("replies")).hasSize(50);
        assertThat(first.get("hasMoreReplies")).isEqualTo(true);
        assertThat((java.util.List<?>)last.get("replies")).hasSize(1);
        assertThat(last.get("hasMoreReplies")).isEqualTo(false);
        assertThatThrownBy(()->discussion.read(tenant,post,1,account())).isInstanceOf(ResponseStatusException.class);
    }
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
    @Test
    void transferRollsBackAndCompetingTransfersHaveOneWinner() throws Exception {
        var owner=account(); var one=account(); var two=account();
        long id=communities.create(new Communities.Named("Transfer",false),owner).get("id");
        members.join(id,one); members.join(id,two);
        var first=new io.github.kathejin.community.membership.Lifecycle.Target(one.getName());
        tx.executeWithoutResult(status->{ lifecycle.transfer(id,first,owner); status.setRollbackOnly(); });
        assertThat(db.queryForObject("select owner_handle from community where id=?",String.class,id)).isEqualTo(owner.getName());
        assertThat(db.queryForObject("select count(*) from audit_event where community_id=? and action='TRANSFER_OWNER'",Integer.class,id)).isZero();
        var barrier=new CyclicBarrier(2);
        try (var pool=Executors.newFixedThreadPool(2)) {
            var results=new java.util.ArrayList<Future<Integer>>();
            for (var target:java.util.List.of(one,two)) {
                results.add(pool.submit(()->{
                    barrier.await(10,TimeUnit.SECONDS);
                    try { lifecycle.transfer(id,new io.github.kathejin.community.membership.Lifecycle.Target(target.getName()),owner); return 200; }
                    catch (ResponseStatusException ex) { return ex.getStatusCode().value(); }
                }));
            }
            assertThat(java.util.List.of(results.getFirst().get(15,TimeUnit.SECONDS),results.getLast().get(15,TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(200,403);
        }
        assertThat(db.queryForObject("select count(*) from audit_event where community_id=? and action='TRANSFER_OWNER'",Integer.class,id)).isOne();
        members.leave(id,owner);
    }

    @Test
    void expiredInvitationDisappearsFromBothInboxesAndCannotBeAccepted() {
        var owner=account(); var guest=account();
        long id=communities.create(new Communities.Named("Private",true),owner).get("id");
        lifecycle.invite(id,new io.github.kathejin.community.membership.Lifecycle.Target(guest.getName()),owner);
        long intent=(long)lifecycle.inbox(guest).getFirst().get("id");
        db.update("update membership_intent set expires_at=now()-interval '1 second' where id=?",intent);
        assertThat(lifecycle.inbox(guest)).isEmpty();
        assertThat(db.queryForList("select * from visible_notifications(?)",guest.getName())).isEmpty();
        assertThatThrownBy(()->lifecycle.resolve(id,intent,"accept",guest)).isInstanceOf(ResponseStatusException.class);
    }
}
