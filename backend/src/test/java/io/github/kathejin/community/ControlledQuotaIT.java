package io.github.kathejin.community;

import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.support.TransactionTemplate;
import static org.assertj.core.api.Assertions.*;

@SpringBootTest(properties={
    "spring.datasource.url=jdbc:tc:postgresql:16:///controlled_quota",
    "spring.datasource.driver-class-name=org.testcontainers.jdbc.ContainerDatabaseDriver",
    "spring.datasource.username=test","spring.datasource.password=test"
})
@ActiveProfiles({"postgres","controlled"})
class ControlledQuotaIT {
    @Autowired JdbcTemplate db;
    @Autowired TransactionTemplate tx;

    @Test void rollbackAndCompetingTransfersPreserveOneRemainingOwnershipSlot() throws Exception {
        db.update("insert into account(handle,password_hash) values ('alice','!'),('bravo','!'),('carol','!')");
        long first=community("alice"),second=community("bravo");
        community("carol");
        for(long id:List.of(first,second)) db.update("insert into membership values (?,'carol','MEMBER')",id);
        tx.executeWithoutResult(s -> {
            db.update("update community set owner_handle='carol' where id=?",first);
            s.setRollbackOnly();
        });
        var barrier=new CyclicBarrier(2);
        try (var pool=Executors.newFixedThreadPool(2)) {
            List<Callable<Boolean>> tasks=List.of(first,second).stream().<Callable<Boolean>>map(id -> () -> {
                barrier.await();
                try { db.update("update community set owner_handle='carol' where id=?",id); return true; }
                catch(DataAccessException ex) {
                    assertThat(ex.getMostSpecificCause()).isInstanceOf(java.sql.SQLException.class);
                    assertThat(((java.sql.SQLException)ex.getMostSpecificCause()).getSQLState()).isEqualTo("P3001");
                    return false;
                }
            }).toList();
            var results=pool.invokeAll(tasks);
            assertThat(List.of(results.get(0).get(),results.get(1).get())).containsExactlyInAnyOrder(true,false);
        }
        assertThat(db.queryForObject("select count(*) from community where owner_handle='carol'",Long.class)).isEqualTo(2);
        assertThat(db.queryForObject("select used from resource_usage where resource='owned' and scope='carol'",Long.class)).isEqualTo(2);
        db.update("insert into board(community_id,name,private) select ?,'Room '||n,false from generate_series(1,10)n",first);
        assertThatThrownBy(()->db.update("insert into board(community_id,name,private) values (?,'Extra',false)",first)).isInstanceOf(DataAccessException.class);
        assertThat(db.queryForObject("select used from resource_usage where resource='boards'",Long.class)).isEqualTo(10);
    }

    private long community(String owner) {
        return tx.execute(s->{
            long id=db.queryForObject("insert into community(name,private,owner_handle) values ('Forum',false,?) returning id",Long.class,owner);
            db.update("insert into membership values (?,?,'MEMBER')",id,owner);
            return id;
        });
    }
}
