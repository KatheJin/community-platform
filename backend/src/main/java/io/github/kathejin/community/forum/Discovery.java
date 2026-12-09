package io.github.kathejin.community.forum;

import io.github.kathejin.community.authorization.Scope;
import jakarta.validation.constraints.*;
import java.security.Principal;
import java.util.*;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.*;
import org.springframework.web.bind.annotation.*;

@RestController
@Profile("postgres")
@Transactional
class Discovery {
    private final JdbcTemplate db;
    private final Scope scope;
    private final ThreadLookup posts;
    Discovery(JdbcTemplate db,Scope scope,ThreadLookup posts){ this.db=db; this.scope=scope; this.posts=posts; }

    @GetMapping("/api/discussions")
    List<Map<String,Object>> feed(@RequestParam(defaultValue="newest") @Pattern(regexp="newest|active") String sort,
            @RequestParam(defaultValue="0") @Min(0) @Max(10000) int page,Principal p){
        return db.queryForList("""
            select * from discussion_feed(?,null)
            order by case when ?='active' then last_activity else created_at end desc,id desc limit 20 offset ?
            """,Scope.handle(p),sort,page*20);
    }

    @GetMapping("/api/bookmarks")
    List<Map<String,Object>> bookmarks(@RequestParam(defaultValue="0") @Min(0) @Max(10000) int page,Principal p){
        return db.queryForList("""
            select f.* from bookmark s join discussion_feed(?,null) f
              on (s.community_id,s.board_id,s.post_id)=(f.community_id,f.board_id,f.id)
            where s.handle=? order by s.saved_at desc,f.id desc limit 20 offset ?
            """,p.getName(),p.getName(),page*20);
    }
    @PutMapping("/api/communities/{id}/posts/{post}/bookmark")
    void save(@PathVariable long id,@PathVariable long post,Principal p){
        scope.community(id,p,true);
        var row=posts.visiblePost(id,post,p);
        db.update("insert into bookmark(handle,community_id,board_id,post_id) values(?,?,?,?) on conflict do nothing",
            p.getName(),id,row.get("board_id"),post);
    }
    @DeleteMapping("/api/communities/{id}/posts/{post}/bookmark")
    void remove(@PathVariable long id,@PathVariable long post,Principal p){
        db.update("delete from bookmark where handle=? and community_id=? and post_id=?",p.getName(),id,post);
    }

    @GetMapping("/api/communities/{id}/overview")
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    Map<String,Object> overview(@PathVariable long id,Principal p){
        Scope.require(scope.community(id,p,false).manager());
        return db.queryForMap("""
            with feed as materialized (select * from discussion_feed(?,?))
            select (select count(*) from membership where community_id=? and role<>'BANNED') members,
              count(*) posts,coalesce(sum(reply_count),0) replies,
              count(*) filter(where created_at>=now()-interval '7 days') week,
              (select count(*) from membership_intent where community_id=? and kind='REQUEST' and state='PENDING' and expires_at>now()) requests,
              (select count(*) from moderation_case mc join board_access(?,?) b on b.id=mc.board_id
               where mc.community_id=? and b.moderatable and mc.status in ('OPEN','APPEALED')) reports,
              max(last_activity) last_activity from feed
            """,p.getName(),id,id,id,id,p.getName(),id);
    }
}
