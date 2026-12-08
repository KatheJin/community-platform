package io.github.kathejin.community.search;

import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import io.micrometer.core.instrument.MeterRegistry;

@Configuration
@Profile("postgres")
@EnableScheduling
class IndexSchedule {}

@Service
@Profile("postgres")
public class IndexWorker {
    private final JdbcTemplate db;
    private final TransactionTemplate tx;
    private final LocalEncoder encoder;
    private final boolean enabled;
    private final MeterRegistry metrics;
    private volatile Map<String,Number> stats=Map.of();

    public IndexWorker(JdbcTemplate db,TransactionTemplate tx,LocalEncoder encoder,MeterRegistry metrics,
            @Value("${search.index.enabled:false}") boolean enabled) {
        this.db=db; this.tx=tx; this.encoder=encoder; this.enabled=enabled; this.metrics=metrics;
        for(String key:List.of("queued","failed","oldest_seconds","ready"))
            metrics.gauge("forum.search.index."+key,this,w->w.stats.getOrDefault(key,0).doubleValue());
    }

    public record Work(long tenant,long board,long post,int version,UUID lease,String text) {
        @Override public String toString() { return "Index work"; }
    }

    @Scheduled(fixedDelayString="${search.index.poll-ms:1000}")
    public void poll() {
        if (!enabled) return;
        try { processBatch(); }
        catch (org.springframework.dao.DataAccessException failure) {
            // The lease recovers the job. JDBC exception details may include parameter values.
            metrics.counter("forum.search.index.database.errors").increment();
        }
    }

    private void processBatch() {
        for(int i=0;i<8;i++){
            var next=claim();
            if(next.isEmpty()) return;
            var job=next.get();
            try { publish(job,encoder.encode("passage",job.text())); }
            catch(LocalEncoder.Unavailable unavailable) {
                db.update("""
                    update search_job set state='failed',lease=null,available_at=now()+make_interval(secs=>least(300,5*least(attempts,60)))
                    where community_id=? and post_id=? and model=? and lease=?
                    """,job.tenant(),job.post(),LocalEncoder.MODEL,job.lease());
                metrics.counter("forum.search.index.retries").increment();
                return;
            }
        }
    }

    @Scheduled(fixedDelay=15000)
    public void sample() {
        var row=db.queryForMap("""
            select count(*) filter(where state in ('pending','running')) queued,count(*) filter(where state='failed') failed,
              count(*) filter(where state='ready') ready,
              coalesce(extract(epoch from now()-min(requested_at) filter(where state<>'ready')),0) oldest_seconds
            from search_job where model=?
            """,LocalEncoder.MODEL);
        Map<String,Number> sample=new HashMap<>();
        row.forEach((k,v)->sample.put(k,(Number)v)); stats=Map.copyOf(sample);
    }

    public Optional<Work> claim() {
        UUID token=UUID.randomUUID();
        return db.query("""
            with candidate as (
                select j.community_id,j.post_id,j.model,p.title,p.body from search_job j
                join post p on (p.community_id,p.id,p.version)=(j.community_id,j.post_id,j.content_version)
                join search_model m on m.model=j.model and m.enabled
                where j.model=? and j.state<>'ready' and j.available_at<=now() and not p.hidden and not p.deleted
                order by j.available_at,j.post_id for update of j skip locked limit 1
            )
            update search_job j set state='running',lease=?,attempts=attempts+1,available_at=now()+interval '2 minutes'
            from candidate c where (j.community_id,j.post_id,j.model)=(c.community_id,c.post_id,c.model)
            returning j.community_id,j.board_id,j.post_id,j.content_version,c.title,c.body
            """,(rs,n)->new Work(rs.getLong(1),rs.getLong(2),rs.getLong(3),rs.getInt(4),token,rs.getString(5)+"\n"+rs.getString(6)),
            LocalEncoder.MODEL,token).stream().findFirst();
    }

    public boolean publish(Work job,List<float[]> chunks) {
        return Boolean.TRUE.equals(tx.execute(status->{
            int changed=db.update("""
                update search_job set state='ready',indexed_at=now(),lease=null
                where community_id=? and post_id=? and model=? and content_version=? and lease=? and state='running'
                """,job.tenant(),job.post(),LocalEncoder.MODEL,job.version(),job.lease());
            if(changed==0) return false;
            db.update("delete from search_chunk where community_id=? and post_id=? and model=?",job.tenant(),job.post(),LocalEncoder.MODEL);
            List<Object[]> rows=new ArrayList<>();
            for(int i=0;i<chunks.size();i++) rows.add(new Object[]{job.tenant(),job.board(),job.post(),LocalEncoder.MODEL,
                    job.version(),i,Arrays.toString(chunks.get(i))});
            db.batchUpdate("""
                insert into search_chunk(community_id,board_id,post_id,model,content_version,chunk_no,embedding)
                values(?,?,?,?,?,?,?::vector)
                """,rows);
            return true;
        }));
    }
}
