package io.github.kathejin.community.moderation;

import static io.github.kathejin.community.authorization.Scope.*;
import io.github.kathejin.community.authorization.Scope;
import io.github.kathejin.community.forum.CaseContent;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.security.Principal;
import io.github.kathejin.community.audit.AuditLog;
import java.util.*;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.*;
import org.springframework.web.bind.annotation.*;

@Profile("postgres")
@RestController
@RequestMapping("/api/communities/{id}/reports")
@Transactional
public class Cases {
    private final AuditLog audit;
    private final Scope scope;
    private final CaseContent content;
    private final JdbcTemplate db;
    public Cases(Scope scope,CaseContent content,JdbcTemplate db,AuditLog audit) {
        this.audit=audit;
        this.scope=scope; this.content=content; this.db=db;
    }

    record Report(@Positive long postId,@Positive Long replyId,@NotBlank @Size(max=500) String reason) {}
    record Reason(@NotBlank @Size(max=500) String reason) {}
    record Decision(@NotNull @Pattern(regexp="HIDE|DISMISS") String outcome,@NotBlank @Size(max=500) String reason) {}
    record Review(@NotNull @Pattern(regexp="RESTORE|UPHOLD") String outcome,@NotBlank @Size(max=500) String reason) {}

    @PostMapping
    public Map<String,Long> report(@PathVariable long id,@Valid @RequestBody Report report,Principal p) {
        require(scope.community(id,p,true).member());
        var target=content.capture(id,report.postId(),report.replyId(),p);
        require(!p.getName().equals(target.author()));
        var inserted=db.queryForList("""
            insert into moderation_case(community_id,board_id,post_id,reply_id,reporter,author,evidence,reason,evidence_hash)
            values (?,?,?,?,?,?,left(?,1000),?,sha256(convert_to(?,'UTF8'))) on conflict do nothing returning id
            """,Long.class,id,target.board(),report.postId(),report.replyId(),p.getName(),
                target.author(),target.evidence(),report.reason().strip(),target.evidence());
        conflict(inserted.isEmpty());
        audit.record(id,p,"REPORT",inserted.getFirst());
        return Map.of("id",inserted.getFirst());
    }

    private static final String VISIBLE="""
            select r.id,r.post_id,r.reply_id,r.reporter,r.author,r.evidence,r.reason,r.status,
                   r.reviewer,r.rationale,r.appeal,r.second_reviewer,r.resolution,b.moderatable
            from moderation_case r join board_access(?,?) b on b.id=r.board_id
            where r.community_id=? and (b.moderatable or r.author=? or r.reporter=?)
            """;

    @GetMapping
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public List<Map<String,Object>> list(@PathVariable long id,Principal p) {
        require(scope.community(id,p,false).member());
        String user=p.getName();
        return db.queryForList(VISIBLE+" order by r.id desc",id,user,id,user,user);
    }

    private Map<String,Object> load(long id,long ticket,Principal p) {
        require(scope.community(id,p,true).member());
        String user=p.getName();
        return db.queryForList(VISIBLE+" and r.id=?",id,user,id,user,user,ticket)
                .stream().findFirst().orElseThrow(Scope::missing);
    }

    private static void reviewer(Map<String,Object> row,Principal p) {
        require(Boolean.TRUE.equals(row.get("moderatable")) && !p.getName().equals(row.get("author"))
                && !p.getName().equals(row.get("reporter")));
    }

    @PostMapping("/{ticket}/decision")
    public void decide(@PathVariable long id,@PathVariable long ticket,@Valid @RequestBody Decision input,Principal p) {
        var row=load(id,ticket,p);
        reviewer(row,p);
        conflict(!row.get("status").equals("OPEN"));
        boolean hide=input.outcome().equals("HIDE");
        if (hide) {
            var current=content.capture(id,(long)row.get("post_id"),(Long)row.get("reply_id"),p);
            boolean matches=Boolean.TRUE.equals(db.queryForObject("""
                select evidence_hash=sha256(convert_to(?,'UTF8')) from moderation_case where community_id=? and id=?
                """,Boolean.class,current.evidence(),id,ticket));
            conflict(!matches);
            content.visibility(id,(long)row.get("post_id"),(Long)row.get("reply_id"),true);
        }
        db.update("update moderation_case set status=?,reviewer=?,rationale=? where community_id=? and id=?",
                hide?"HIDDEN":"DISMISSED",p.getName(),input.reason().strip(),id,ticket);
        audit.record(id,p,input.outcome(),ticket);
    }

    @PostMapping("/{ticket}/appeal")
    public void appeal(@PathVariable long id,@PathVariable long ticket,@Valid @RequestBody Reason input,Principal p) {
        var row=load(id,ticket,p);
        require(row.get("author").equals(p.getName()));
        conflict(!row.get("status").equals("HIDDEN"));
        db.update("update moderation_case set status='APPEALED',appeal=? where community_id=? and id=?",
                input.reason().strip(),id,ticket);
        audit.record(id,p,"APPEAL",ticket);
    }

    @PostMapping("/{ticket}/review")
    public void review(@PathVariable long id,@PathVariable long ticket,@Valid @RequestBody Review input,Principal p) {
        var row=load(id,ticket,p);
        reviewer(row,p);
        require(!p.getName().equals(row.get("reviewer")));
        conflict(!row.get("status").equals("APPEALED"));
        boolean restore=input.outcome().equals("RESTORE");
        if (restore) content.visibility(id,(long)row.get("post_id"),(Long)row.get("reply_id"),false);
        db.update("update moderation_case set status=?,second_reviewer=?,resolution=? where community_id=? and id=?",
                restore?"RESTORED":"UPHELD",p.getName(),input.reason().strip(),id,ticket);
        audit.record(id,p,input.outcome(),ticket);
    }
}
