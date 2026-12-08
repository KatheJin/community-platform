package io.github.kathejin.community.forum;

import static io.github.kathejin.community.authorization.Scope.*;
import io.github.kathejin.community.authorization.Scope;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.security.Principal;
import java.util.*;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.*;
import org.springframework.web.bind.annotation.*;

@Profile("postgres")
@RestController
@RequestMapping("/api/communities/{id}")
@Transactional
public class Discussion {
    private final JdbcTemplate db;
    private final Scope scope;
    public Discussion(JdbcTemplate db,Scope scope) { this.db=db; this.scope=scope; }

    record Draft(@NotBlank @Size(max=160) String title,@NotBlank @Size(max=16000) String body) {}
    record Edit(@NotBlank @Size(max=160) String title,@NotBlank @Size(max=16000) String body,@Min(1) int version) {}
    record Reply(@NotBlank @Size(max=4000) String body,Long parentId) {}
    record Flags(boolean pinned,boolean locked,@Min(1) int version) {}

    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    @GetMapping("/posts")
    public List<Map<String,Object>> list(@PathVariable long id,@RequestParam(required=false) Long board,
            @RequestParam(defaultValue="") @Size(max=160) String q,
            @RequestParam(defaultValue="newest") @Pattern(regexp="newest|oldest") String sort,
            @RequestParam(defaultValue="all") @Pattern(regexp="all|locked|pinned") String filter,
            @RequestParam(defaultValue="0") @Min(0) @Max(1000000) int page, Principal p) {
        scope.community(id,p,false);
        if (board!=null) scope.board(id,board,p);
        String order=sort.equals("oldest") ? "asc" : "desc";
        return db.queryForList("""
            select t.id,t.title,t.author,t.board_id,b.name as board_name,t.created_at,t.pinned,t.locked
            from post t join board_access(?,?) b on b.id=t.board_id
            where t.community_id=? and not t.hidden and not t.deleted and (cast(? as bigint) is null or t.board_id=?)
            and (?='' or t.search_document @@ websearch_to_tsquery('simple',?))
            and (?<>'locked' or t.locked) and (?<>'pinned' or t.pinned)
            order by t.pinned desc,t.id """ + " " + order + " limit 20 offset ?",
            id,handle(p),id,board,board,q.strip(),q.strip(),filter,filter,page*20);
    }

    @PostMapping("/boards/{board}/posts")
    public Map<String,Long> create(@PathVariable long id,@PathVariable long board,@Valid @RequestBody Draft draft,Principal p) {
        scope.community(id,p,true);
        require(Boolean.TRUE.equals(scope.board(id,board,p).get("writable")));
        return Map.of("id",db.queryForObject("""
            insert into post(community_id,board_id,author,title,body) values (?,?,?,?,?) returning id
            """,Long.class,id,board,p.getName(),draft.title().strip(),draft.body().strip()));
    }

    public Map<String,Object> visiblePost(long id,long post,Principal actor) {
        return db.queryForList("""
            select t.id,t.title,t.body,t.author,t.board_id,t.version,t.pinned,t.locked,t.created_at,
                   b.writable,b.moderatable,b.name as board_name
            from post t join board_access(?,?) b on b.id=t.board_id where t.community_id=? and t.id=?
            and not t.hidden and not t.deleted
            """,id,handle(actor),id,post).stream().findFirst().orElseThrow(Scope::missing);
    }

    @GetMapping("/posts/{post}")
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public Map<String,Object> read(@PathVariable long id,@PathVariable long post,Principal p) {
        var result=visiblePost(id,post,p);
        result.put("replies",db.queryForList("""
            select id,author,body,parent_id,created_at from reply
            where community_id=? and post_id=? and not hidden order by id
            """,id,post));
        return result;
    }

    private Map<String,Object> authorPost(long id,long post,Principal p,int version) {
        scope.community(id,p,true);
        var row=visiblePost(id,post,p);
        require(p.getName().equals(row.get("author")) && Boolean.TRUE.equals(row.get("writable")));
        conflict(Boolean.TRUE.equals(row.get("locked")) || (int)row.get("version")!=version);
        return row;
    }

    @PutMapping("/posts/{post}")
    public void edit(@PathVariable long id,@PathVariable long post,@Valid @RequestBody Edit input,Principal p) {
        authorPost(id,post,p,input.version());
        db.update("update post set title=?,body=?,version=version+1 where community_id=? and id=?",
                input.title().strip(),input.body().strip(),id,post);
    }

    @DeleteMapping("/posts/{post}")
    public void delete(@PathVariable long id,@PathVariable long post,@RequestParam @Min(1) int version,Principal p) {
        authorPost(id,post,p,version);
        db.update("update post set deleted=true,version=version+1 where community_id=? and id=?",id,post);
    }

    @PostMapping("/posts/{post}/replies")
    public Map<String,Long> reply(@PathVariable long id,@PathVariable long post,@Valid @RequestBody Reply input,Principal p) {
        scope.community(id,p,true);
        var row=visiblePost(id,post,p);
        require(Boolean.TRUE.equals(row.get("writable")));
        conflict(Boolean.TRUE.equals(row.get("locked")));
        if (input.parentId()!=null && db.queryForList("""
                select id from reply where community_id=? and post_id=? and id=? and not hidden
                """,Long.class,id,post,input.parentId()).isEmpty()) throw missing();
        return Map.of("id",db.queryForObject("""
            insert into reply(community_id,post_id,parent_id,author,body) values (?,?,?,?,?) returning id
            """,Long.class,id,post,input.parentId(),p.getName(),input.body().strip()));
    }

    @PutMapping("/posts/{post}/flags")
    public void flags(@PathVariable long id,@PathVariable long post,@Valid @RequestBody Flags flags,Principal p) {
        scope.community(id,p,true);
        var row=visiblePost(id,post,p);
        require(Boolean.TRUE.equals(row.get("moderatable")));
        conflict((int)row.get("version")!=flags.version());
        db.update("update post set locked=?,pinned=?,version=version+1 where community_id=? and id=?",
                flags.locked(),flags.pinned(),id,post);
        scope.audit(id,p,"FLAGS_LOCK_"+flags.locked()+"_PIN_"+flags.pinned(),post);
    }
}
