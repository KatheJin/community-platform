package io.github.kathejin.community.membership;

import static io.github.kathejin.community.authorization.Scope.*;
import io.github.kathejin.community.authorization.Scope;
import io.github.kathejin.community.audit.AuditLog;
import jakarta.validation.Valid;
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
@RequestMapping("/api")
public class Lifecycle {
    private final JdbcTemplate db;
    private final Scope scope;
    private final MembershipWriter members;
    private final AuditLog audit;

    public Lifecycle(JdbcTemplate db, Scope scope, MembershipWriter members, AuditLog audit) {
        this.db=db; this.scope=scope; this.members=members; this.audit=audit;
    }

    public record Target(@NotNull @Pattern(regexp="[a-z][a-z0-9_]{2,31}") String handle) {}
    record Destination(@Positive long communityId) {}

    private void expire(long id) {
        db.update("update membership_intent set state='EXPIRED' where community_id=? and state='PENDING' and expires_at<=statement_timestamp()",id);
    }

    @PostMapping("/communities/{id}/invitations")
    public void invite(@PathVariable long id,@Valid @RequestBody Target target,Principal p) {
        require(scope.community(id,p,true).manager());
        expire(id);
        int inserted=db.update("""
            insert into membership_intent(community_id,kind,issuer,recipient)
            select ?,'INVITE',?,a.handle from account a where a.handle=?
            and not exists(select 1 from membership m where m.community_id=? and m.handle=a.handle)
            on conflict do nothing
            """,id,p.getName(),target.handle(),id);
        conflict(inserted!=1);
        audit.record(id,p,"INVITE",target.handle());
    }

    @PostMapping("/membership/requests")
    public void apply(@Valid @RequestBody Destination target,Principal p) {
        long id=target.communityId();
        var locked=db.queryForList("select id from community where id=? and private for update",Long.class,id);
        if (locked.isEmpty()) return;
        expire(id);
        db.update("""
            insert into membership_intent(community_id,kind,issuer,recipient)
            select ?,'REQUEST',?,? where not exists(select 1 from membership where community_id=? and handle=?)
            on conflict do nothing
            """,id,p.getName(),p.getName(),id,p.getName());
    }

    @GetMapping("/communities/{id}/intents")
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public List<Map<String,Object>> pending(@PathVariable long id,Principal p) {
        require(scope.community(id,p,false).manager());
        return db.queryForList("""
            select id,kind,recipient,expires_at from membership_intent where community_id=?
            and state='PENDING' and expires_at>statement_timestamp() order by id
            """,id);
    }

    @GetMapping("/membership/invitations")
    @Transactional(readOnly=true)
    public List<Map<String,Object>> inbox(Principal p) {
        return db.queryForList("""
            select i.id,c.id as community_id,c.name,i.expires_at from membership_intent i
            join community c on c.id=i.community_id where kind='INVITE' and state='PENDING'
            and expires_at>statement_timestamp() and recipient=? order by i.id desc
            """,p.getName());
    }

    @PostMapping("/communities/{id}/intents/{intent}/{operation}")
    public void resolve(@PathVariable long id,@PathVariable long intent,@PathVariable String operation,Principal p) {
        boolean accept=operation.equals("accept");
        if (accept) {
            db.queryForList("select id from community where id=? for update",Long.class,id);
        } else {
            if (!Set.of("approve","reject","revoke").contains(operation)) throw missing();
            require(scope.community(id,p,true).manager());
        }
        String kind=accept || operation.equals("revoke") ? "INVITE" : "REQUEST";
        String state=switch(operation) {case "reject" -> "REJECTED"; case "revoke" -> "REVOKED"; default -> "ACCEPTED";};
        var targets=db.queryForList("""
            update membership_intent set state=? where community_id=? and id=? and kind=?
            and state='PENDING' and expires_at>statement_timestamp() and (not ? or recipient=?) returning recipient
            """,String.class,state,id,intent,kind,accept,p.getName());
        String target=targets.stream().findFirst().orElseThrow(Scope::missing);
        if (state.equals("ACCEPTED")) members.add(id,target);
        audit.record(id,p,kind+"_"+state,target);
    }

    @PostMapping("/communities/{id}/owner")
    public void transfer(@PathVariable long id,@Valid @RequestBody Target target,Principal p) {
        require(scope.community(id,p,true).owner());
        conflict(target.handle().equals(p.getName()));
        var roles=db.queryForList("select role from membership where community_id=? and handle=? and role<>'BANNED'",
                String.class,id,target.handle());
        if (roles.isEmpty()) throw missing();
        // Both accounts start their new tenure without inherited board duties or custom grants.
        db.update("delete from moderator_duty where community_id=? and handle in (?,?)",id,p.getName(),target.handle());
        db.update("delete from role_assignment where community_id=? and handle in (?,?)",id,p.getName(),target.handle());
        db.update("update membership set role='MEMBER' where community_id=? and handle in (?,?)",id,p.getName(),target.handle());
        db.update("update community set owner_handle=? where id=?",target.handle(),id);
        audit.record(id,p,"TRANSFER_OWNER",target.handle());
    }
}
