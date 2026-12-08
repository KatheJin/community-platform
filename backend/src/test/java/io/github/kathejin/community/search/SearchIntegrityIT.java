package io.github.kathejin.community.search;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import java.security.Principal;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.support.TransactionTemplate;

@SpringBootTest(properties={
    "spring.datasource.url=jdbc:tc:postgresql:16:///search_contract",
    "spring.datasource.driver-class-name=org.testcontainers.jdbc.ContainerDatabaseDriver",
    "spring.datasource.username=test","spring.datasource.password=test"
})
@ActiveProfiles("postgres")
class SearchIntegrityIT {
    @Autowired JdbcTemplate db;
    @Autowired TransactionTemplate tx;
    @Autowired IndexWorker worker;
    @Autowired SearchApi api;
    @MockitoBean LocalEncoder encoder;

    record Fixture(long tenant,long board,String owner) {}
    Fixture fixture(boolean restricted) {
        return tx.execute(status->{
            String owner="u"+UUID.randomUUID().toString().substring(0,8);
            db.update("insert into account(handle,password_hash) values(?,'fixture')",owner);
            long tenant=db.queryForObject("insert into community(name,private,owner_handle) values('Study',?,?) returning id",Long.class,restricted,owner);
            db.update("insert into membership(community_id,handle,role) values(?,?,'MEMBER')",tenant,owner);
            long board=db.queryForObject("insert into board(community_id,name,private) values(?,'Reading',false) returning id",Long.class,tenant);
            return new Fixture(tenant,board,owner);
        });
    }
    static List<float[]> vectors() { var v=new float[384];v[0]=1;return List.of(v); }
    long post(Fixture f,String title) {
        return db.queryForObject("insert into post(community_id,board_id,author,title,body) values(?,?,?,?,?) returning id",
                Long.class,f.tenant,f.board,f.owner,title,"Workshop notes");
    }
    void drain() {
        Optional<IndexWorker.Work> work;
        while((work=worker.claim()).isPresent()) assertThat(worker.publish(work.get(),vectors())).isTrue();
    }
    SearchApi.Query query(SearchApi.Mode mode) {return new SearchApi.Query("Workshop",mode,null,0,"relevance","all");}

    @Test
    void expiredLeaseRetryStaleCompletionAndVisibilityChanges() {
        drain();var f=fixture(false);long post=post(f,"Original");
        var abandoned=worker.claim().orElseThrow();
        assertThat(worker.claim()).isEmpty();
        db.update("update search_job set available_at=now()-interval '1 minute' where post_id=?",post);
        var recovered=worker.claim().orElseThrow();
        assertThat(worker.publish(abandoned,vectors())).isFalse();
        db.update("update post set title='Edited',version=version+1 where id=?",post);
        assertThat(worker.publish(recovered,vectors())).isFalse();
        drain();
        when(encoder.encode(anyString(),anyString())).thenReturn(vectors());
        assertThat(api.search(f.tenant,query(SearchApi.Mode.SEMANTIC),null).items()).hasSize(1);
        db.update("update post set body='Revised',version=version+1 where id=?",post);
        assertThat(api.search(f.tenant,query(SearchApi.Mode.SEMANTIC),null).items()).isEmpty();
        when(encoder.encode(eq("passage"),anyString())).thenThrow(new LocalEncoder.Unavailable());
        var retryWorker=new IndexWorker(db,tx,encoder,new io.micrometer.core.instrument.simple.SimpleMeterRegistry(),true);
        retryWorker.poll();
        assertThat(db.queryForObject("select state from search_job where post_id=?",String.class,post)).isEqualTo("failed");
        db.update("update search_job set available_at=now() where post_id=?",post);
        doReturn(vectors()).when(encoder).encode(eq("passage"),anyString());
        retryWorker.poll();
        assertThat(db.queryForObject("select state from search_job where post_id=?",String.class,post)).isEqualTo("ready");
        for(String flag:List.of("hidden","deleted")) {
            db.update("update post set "+flag+"=true,version=version+1 where id=?",post);
            assertThat(db.queryForObject("select count(*) from search_chunk where post_id=?",Integer.class,post)).isZero();
            assertThat(api.search(f.tenant,query(SearchApi.Mode.SEMANTIC),null).items()).isEmpty();
            db.update("update post set "+flag+"=false,version=version+1 where id=?",post);
            drain();
        }
        db.queryForList("select rebuild_search(?)",LocalEncoder.MODEL);
        assertThat(api.search(f.tenant,query(SearchApi.Mode.SEMANTIC),null).items()).isEmpty();
        drain();
        db.queryForList("select rebuild_search('future-revision')");
        assertThat(db.queryForObject("select count(*) from search_job where post_id=? and model='future-revision' and state='pending'",Integer.class,post)).isOne();
    }

    @Test
    void emptyShortOfflineAndPaginationUseOnlyVisibleRows() {
        var f=fixture(false);
        long first=post(f,"Workshop 研");
        for(int i=0;i<22;i++) post(f,"Workshop 研 "+i);
        var empty=api.search(f.tenant,new SearchApi.Query("  ",SearchApi.Mode.HYBRID,null,null,null,null),null);
        assertThat(empty.status()).isEqualTo("EMPTY");
        assertThat(empty.items()).isEmpty();
        var shortWord=api.search(f.tenant,new SearchApi.Query("研",SearchApi.Mode.SEMANTIC,f.board,0,"oldest","all"),null);
        assertThat(shortWord.status()).isEqualTo("SHORT_QUERY");
        assertThat(shortWord.effectiveMode()).isEqualTo(SearchApi.Mode.KEYWORD);
        assertThat(shortWord.items()).hasSize(20);
        assertThat(shortWord.items().getFirst().get("id")).isEqualTo(first);
        assertThat(shortWord.hasMore()).isTrue();
        var rest=api.search(f.tenant,new SearchApi.Query("研",SearchApi.Mode.KEYWORD,f.board,1,"oldest","all"),null);
        assertThat(rest.items()).hasSize(3);
        assertThat(rest.hasMore()).isFalse();
        assertThat(rest.items()).doesNotContainAnyElementsOf(shortWord.items());
        when(encoder.encode(eq("query"),anyString())).thenThrow(new LocalEncoder.Unavailable());
        var offline=api.search(f.tenant,query(SearchApi.Mode.HYBRID),null);
        assertThat(offline.status()).isEqualTo("MODEL_OFFLINE");
        assertThat(offline.items()).hasSize(20);
        var pinned=api.search(f.tenant,new SearchApi.Query("Workshop",SearchApi.Mode.KEYWORD,null,0,null,"pinned"),null);
        assertThat(pinned.items()).isEmpty();
    }

    @Test
    void revokedAccessWhileInferenceIsRunningCannotReturnEarlierSnapshot() throws Exception {
        var f=fixture(true);var member=fixture(false);long post=post(f,"Workshop");drain();
        db.update("insert into membership(community_id,handle,role) values(?,?,'MEMBER')",f.tenant,member.owner);
        var entered=new CountDownLatch(1);var proceed=new CountDownLatch(1);
        when(encoder.encode(anyString(),anyString())).thenAnswer(invocation->{
            entered.countDown();if(!proceed.await(8,TimeUnit.SECONDS))throw new AssertionError();return vectors();});
        try(var pool=Executors.newSingleThreadExecutor()){
            var future=pool.submit(()->api.search(f.tenant,query(SearchApi.Mode.HYBRID),()->member.owner));
            assertThat(entered.await(8,TimeUnit.SECONDS)).isTrue();
            db.update("delete from membership where community_id=? and handle=?",f.tenant,member.owner);
            proceed.countDown();
            assertThat(future.get(10,TimeUnit.SECONDS).items()).isEmpty();
        } finally {proceed.countDown();}
        assertThatThrownBy(()->api.related(f.tenant,post,null)).isInstanceOf(org.springframework.web.server.ResponseStatusException.class);
    }

    @Test
    void aMemberOfAnotherTenantCannotDiscoverPrivatePosts() {
        var privateTenant=fixture(true);
        var separateTenant=fixture(false);
        Principal reader=()->separateTenant.owner;
        long privatePost=post(privateTenant,"Workshop");
        drain();
        for(var mode:SearchApi.Mode.values()) {
            assertThatThrownBy(()->api.search(privateTenant.tenant,query(mode),reader))
                .isInstanceOfSatisfying(org.springframework.web.server.ResponseStatusException.class,
                    failure->assertThat(failure.getStatusCode().value()).isEqualTo(404));
        }
        assertThatThrownBy(()->api.related(separateTenant.tenant,privatePost,reader))
            .isInstanceOf(org.springframework.web.server.ResponseStatusException.class);
        assertThatThrownBy(()->api.duplicates(separateTenant.tenant,
            new SearchApi.Draft("Workshop","Private subject",privateTenant.board),reader))
            .isInstanceOf(org.springframework.web.server.ResponseStatusException.class);
    }

    @Test
    void hiddenCandidatesCannotChangeObservableFusionOrSuggestions() {
        var f=fixture(false);post(f,"Workshop notes");long source=post(f,"Workshop");drain();
        when(encoder.encode(anyString(),anyString())).thenReturn(vectors());
        var before=new EnumMap<SearchApi.Mode,SearchApi.Results>(SearchApi.Mode.class);
        for(var m:SearchApi.Mode.values()) before.put(m,api.search(f.tenant,query(m),null));
        var related=api.related(f.tenant,source,null);
        var outsider=fixture(false);Principal member=()->outsider.owner;
        db.update("insert into membership(community_id,handle,role) values(?,?,'MEMBER')",f.tenant,outsider.owner);
        var draft=new SearchApi.Draft("Workshop","notes",f.board);
        var duplicate=api.duplicates(f.tenant,draft,member);
        var secret=new Fixture(f.tenant,db.queryForObject("insert into board(community_id,name,private) values(?,'Hidden',true) returning id",Long.class,f.tenant),f.owner);
        for(int i=0;i<24;i++)post(secret,"Workshop");drain();
        for(var m:SearchApi.Mode.values())assertThat(api.search(f.tenant,query(m),null)).isEqualTo(before.get(m));
        assertThat(api.related(f.tenant,source,null)).isEqualTo(related);
        assertThat(api.duplicates(f.tenant,draft,member)).isEqualTo(duplicate);
        assertThatThrownBy(()->api.duplicates(f.tenant,new SearchApi.Draft("Workshop","notes",secret.board),member))
            .isInstanceOf(org.springframework.web.server.ResponseStatusException.class);
    }
}
