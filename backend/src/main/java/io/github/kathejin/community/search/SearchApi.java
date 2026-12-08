package io.github.kathejin.community.search;

import io.github.kathejin.community.authorization.Scope;
import io.micrometer.core.instrument.MeterRegistry;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.security.Principal;
import java.util.*;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

@RestController
@Profile("postgres")
@RequestMapping("/api/communities/{id}/search")
public class SearchApi {
    public enum Mode { FTS, KEYWORD, SEMANTIC, HYBRID }
    public record Query(@NotNull @Size(max=512) String query,@NotNull Mode mode,@Positive Long board,
            @Min(0) @Max(10000) Integer page,@Pattern(regexp="relevance|newest|oldest") String sort,
            @Pattern(regexp="all|locked|pinned") String filter) {}
    public record Draft(@NotBlank @Size(max=160) String title,@NotNull @Size(max=16000) String body,@Positive long board) {}
    public record Results(Mode effectiveMode,String status,List<Map<String,Object>> items,boolean hasMore) {}
    private final Scope scope;
    private final JdbcTemplate db;
    private final LocalEncoder encoder;
    private final MeterRegistry metrics;

    SearchApi(Scope scope,JdbcTemplate db,LocalEncoder encoder,MeterRegistry metrics) {
        this.scope=scope; this.db=db; this.encoder=encoder; this.metrics=metrics;
    }

    @PostMapping
    public Results search(@PathVariable long id,@Valid @RequestBody Query query,Principal actor) {
        return retrieve(id,actor,query,query.query().strip(),null,null,false,0.78);
    }

    @PostMapping("/related/{post}")
    public Results related(@PathVariable long id,@PathVariable long post,Principal actor) {
        scope.community(id,actor,false);
        var source=db.queryForList("""
            select p.title,left(p.body,640) body,p.version from post p join board_access(?,?) b on b.id=p.board_id
            where p.community_id=? and p.id=? and not p.hidden and not p.deleted
            """,id,Scope.handle(actor),id,post).stream().findFirst().orElseThrow(Scope::missing);
        String title=(String)source.get("title");
        return retrieve(id,actor,new Query(title,Mode.HYBRID,null,0,"relevance","all"),
                title+" "+source.get("body"),post,(Integer)source.get("version"),false,0.81);
    }

    @PostMapping("/duplicates")
    public Results duplicates(@PathVariable long id,@Valid @RequestBody Draft draft,Principal actor) {
        return retrieve(id,actor,new Query(draft.title().strip(),Mode.HYBRID,draft.board(),0,"relevance","all"),
                draft.title()+" "+draft.body(),null,null,true,0.90);
    }

    private Results retrieve(long id,Principal actor,Query input,String semanticText,Long source,Integer sourceVersion,
            boolean writable,double threshold) {
        scope.community(id,actor,false);
        if(input.board()!=null) {
            var board=scope.board(id,input.board(),actor);
            if(writable) Scope.require(Boolean.TRUE.equals(board.get("writable")));
        }
        var timer=io.micrometer.core.instrument.Timer.start(metrics);
        try {
            String needle=input.query().strip();
            Mode mode=input.mode();
            if(needle.isEmpty()) return new Results(mode,"EMPTY",List.of(),false);
            String vector=null,status="OK";
            if(mode==Mode.HYBRID || mode==Mode.SEMANTIC) {
                if(needle.codePointCount(0,needle.length())==1) {
                    mode=Mode.KEYWORD; status="SHORT_QUERY";
                } else try {
                    vector=Arrays.toString(encoder.encode("query",semanticText).getFirst());
                } catch(LocalEncoder.Unavailable ex) {
                    mode=Mode.KEYWORD; status="MODEL_OFFLINE";
                    metrics.counter("forum.search.fallback").increment();
                }
            }
            // No transaction spans inference. This final statement rechecks board, source and post versions together.
            int size=writable || source!=null ? 5 : 20;
            var rows=db.queryForList("""
                select * from search_rank(?::bigint,?::text,?::bigint,?::text,?::text,?::vector,?::text,
                    ?::bigint,?::int,?::boolean,?::real,?::text,?::text,?::int,?::int)
                """,id,Scope.handle(actor),input.board(),needle,mode.name(),vector,LocalEncoder.MODEL,source,sourceVersion,writable,
                    threshold,Objects.requireNonNullElse(input.sort(),"relevance"),Objects.requireNonNullElse(input.filter(),"all"),
                    Objects.requireNonNullElse(input.page(),0)*size,size+1);
            return new Results(mode,status,rows.subList(0,Math.min(rows.size(),size)),rows.size()>size);
        } finally { timer.stop(metrics.timer("forum.search.duration","mode",input.mode().name())); }
    }
}
