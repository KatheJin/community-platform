package io.github.kathejin.community.community;

import io.github.kathejin.community.authorization.Scope;
import static io.github.kathejin.community.authorization.Scope.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.security.Principal;
import java.util.*;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@Profile("postgres")
@RequestMapping("/api/communities")
@Transactional
public class Communities {
    private final JdbcTemplate db;
    private final Scope scope;
    public Communities(JdbcTemplate db, Scope scope) { this.db=db; this.scope=scope; }
    record Named(@NotBlank @Size(max=80) String name, boolean restricted) {}
    record Member(@NotNull @Pattern(regexp="[a-z][a-z0-9_]{2,31}") String handle) {}
    record Change(@NotNull @Pattern(regexp="MEMBER|MODERATOR|ADMINISTRATOR|BANNED") String role) {}
    record Grant(@NotBlank @Size(max=60) String name, Long boardId,
                 @NotNull @Pattern(regexp="READ|WRITE|MODERATE") String capability) {}

    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    @GetMapping
    public List<Map<String,Object>> discover(Principal p) {
        return db.queryForList("""
                select c.id,c.name,c.private as restricted,
                       case when c.owner_handle=m.handle then 'OWNER' else coalesce(m.role,'GUEST') end as role
                from community c left join membership m
                on m.community_id=c.id and m.handle=? where (not c.private or m.handle is not null)
                and m.role is distinct from 'BANNED' order by c.name,c.id
                """,handle(p));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String,Long> create(@Valid @RequestBody Named input, Principal p) {
        long id=db.queryForObject("insert into community(name,private,owner_handle) values (?,?,?) returning id",
                Long.class,input.name().strip(),input.restricted(),p.getName());
        add(id,p.getName());
        scope.audit(id,p,"COMMUNITY_CREATE",id);
        return Map.of("id",id);
    }

    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    @GetMapping("/{id}")
    public Scope.Community detail(@PathVariable long id, Principal p) { return scope.community(id,p,false); }

    private void add(long id, String handle) {
        int count=db.update("""
                insert into membership(community_id,handle,role) select ?,handle,'MEMBER' from account where handle=?
                on conflict do nothing
                """,id,handle);
        conflict(count!=1);
    }

    @PostMapping("/{id}/join")
    public void join(@PathVariable long id, Principal p) {
        var c=scope.community(id,p,true);
        require(!c.restricted());
        add(id,p.getName());
    }

    @PostMapping("/{id}/leave")
    public void leave(@PathVariable long id, Principal p) {
        var c=scope.community(id,p,true);
        require(c.member() && !c.owner());
        db.update("delete from membership where community_id=? and handle=?",id,p.getName());
    }

    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    @GetMapping("/{id}/members")
    public List<Map<String,Object>> members(@PathVariable long id, Principal p) {
        require(scope.community(id,p,false).manager());
        return db.queryForList("""
                select m.handle,case when c.owner_handle=m.handle then 'OWNER' else m.role end as role
                from membership m join community c on c.id=m.community_id where c.id=? order by m.handle
                """,id);
    }

    @PostMapping("/{id}/members")
    public void admit(@PathVariable long id,@Valid @RequestBody Member input,Principal p) {
        require(scope.community(id,p,true).manager());
        add(id,input.handle());
        scope.audit(id,p,"ADMIT",input.handle());
    }

    private String manageable(long id, String target, Principal p, Scope.Community c) {
        require(c.manager() && !target.equals(p.getName()));
        var role=db.queryForList("""
                select m.role from membership m join community c on c.id=m.community_id
                where c.id=? and m.handle=? and c.owner_handle<>m.handle
                """,String.class,id,target).stream().findFirst().orElseThrow(Scope::missing);
        require(c.owner() || role.equals("MEMBER") || role.equals("BANNED"));
        return role;
    }

    @PutMapping("/{id}/members/{target}")
    public void change(@PathVariable long id,@PathVariable String target,@Valid @RequestBody Change input,Principal p) {
        var c=scope.community(id,p,true);
        manageable(id,target,p,c);
        require(c.owner() || Set.of("MEMBER","BANNED").contains(input.role()));
        db.update("delete from moderator_duty where community_id=? and handle=?",id,target);
        db.update("update membership set role=? where community_id=? and handle=?",input.role(),id,target);
        db.update("delete from role_assignment where community_id=? and handle=?",id,target);
        scope.audit(id,p,"MEMBERSHIP_"+input.role(),target);
    }

    @DeleteMapping("/{id}/members/{target}")
    public void remove(@PathVariable long id,@PathVariable String target,Principal p) {
        var c=scope.community(id,p,true);
        manageable(id,target,p,c);
        db.update("delete from membership where community_id=? and handle=?",id,target);
        scope.audit(id,p,"REMOVE_MEMBER",target);
    }

    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    @GetMapping("/{id}/boards")
    public List<Map<String,Object>> boards(@PathVariable long id,Principal p) {
        scope.community(id,p,false);
        return db.queryForList("select * from board_access(?,?) order by id",id,handle(p));
    }

    @PostMapping("/{id}/boards")
    public Map<String,Long> board(@PathVariable long id,@Valid @RequestBody Named input,Principal p) {
        require(scope.community(id,p,true).manager());
        long board=db.queryForObject("insert into board(community_id,name,private) values (?,?,?) returning id",
                Long.class,id,input.name().strip(),input.restricted());
        scope.audit(id,p,"CREATE_BOARD",board);
        return Map.of("id",board);
    }

    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    @GetMapping("/{id}/roles")
    public List<Map<String,Object>> roles(@PathVariable long id,Principal p) {
        require(scope.community(id,p,false).owner());
        return db.queryForList("""
            select r.id,r.name,r.board_id,r.capability,coalesce(string_agg(x.handle,', ' order by x.handle),'') as holders
            from community_role r left join role_assignment x on (x.community_id,x.role_id)=(r.community_id,r.id)
            where r.community_id=? group by r.id order by r.id
            """,id);
    }

    @GetMapping("/{id}/duties")
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public List<Map<String,Object>> duties(@PathVariable long id,Principal p) {
        require(scope.community(id,p,false).owner());
        return db.queryForList("select board_id,handle from moderator_duty where community_id=? order by board_id,handle",id);
    }

    @PutMapping("/{id}/boards/{board}/moderators/{target}")
    public void delegate(@PathVariable long id,@PathVariable long board,@PathVariable String target,Principal p) {
        require(scope.community(id,p,true).owner());
        scope.board(id,board,p);
        int count=db.update("""
            insert into moderator_duty(community_id,board_id,handle)
            select community_id,?,handle from membership where community_id=? and handle=? and role='MODERATOR'
            on conflict do nothing
            """,board,id,target);
        conflict(count!=1);
        scope.audit(id,p,"DELEGATE_BOARD",board+"/"+target);
    }

    @DeleteMapping("/{id}/boards/{board}/moderators/{target}")
    public void endDuty(@PathVariable long id,@PathVariable long board,@PathVariable String target,Principal p) {
        require(scope.community(id,p,true).owner());
        if(db.update("delete from moderator_duty where community_id=? and board_id=? and handle=?",id,board,target)==0) throw missing();
        scope.audit(id,p,"END_BOARD_DUTY",board+"/"+target);
    }

    @PostMapping("/{id}/roles")
    public void role(@PathVariable long id,@Valid @RequestBody Grant input,Principal p) {
        require(scope.community(id,p,true).owner());
        if (input.boardId()!=null) scope.board(id,input.boardId(),p);
        int n=db.update("""
            insert into community_role(community_id,name,board_id,capability) values (?,?,?,?)
            on conflict do nothing
            """,id,input.name().strip(),input.boardId(),input.capability());
        conflict(n!=1);
        scope.audit(id,p,"CREATE_ROLE",input.name());
    }

    @PutMapping("/{id}/roles/{role}")
    public void configure(@PathVariable long id,@PathVariable long role,@Valid @RequestBody Grant input,Principal p) {
        require(scope.community(id,p,true).owner());
        if (input.boardId()!=null) scope.board(id,input.boardId(),p);
        conflict(!db.queryForList("select id from community_role where community_id=? and name=? and id<>?",
                Long.class,id,input.name().strip(),role).isEmpty());
        if (db.update("update community_role set name=?,board_id=?,capability=? where community_id=? and id=?",
                input.name().strip(),input.boardId(),input.capability(),id,role)==0) throw missing();
        scope.audit(id,p,"CHANGE_ROLE_"+input.capability(),role);
    }

    @DeleteMapping("/{id}/roles/{role}")
    public void retire(@PathVariable long id,@PathVariable long role,Principal p) {
        require(scope.community(id,p,true).owner());
        if (db.update("delete from community_role where community_id=? and id=?",id,role)==0) throw missing();
        scope.audit(id,p,"RETIRE_ROLE",role);
    }

    @PutMapping("/{id}/roles/{role}/members/{target}")
    public void assign(@PathVariable long id,@PathVariable long role,@PathVariable String target,Principal p) {
        require(scope.community(id,p,true).owner());
        int n=db.update("""
            insert into role_assignment(community_id,role_id,handle) select r.community_id,r.id,m.handle
            from community_role r join membership m on r.community_id=m.community_id
            where r.community_id=? and r.id=? and m.handle=? and m.role<>'BANNED' on conflict do nothing
            """,id,role,target);
        conflict(n!=1);
        scope.audit(id,p,"GRANT_ROLE",role+"/"+target);
    }

    @DeleteMapping("/{id}/roles/{role}/members/{target}")
    public void revoke(@PathVariable long id,@PathVariable long role,@PathVariable String target,Principal p) {
        require(scope.community(id,p,true).owner());
        if (db.update("delete from role_assignment where community_id=? and role_id=? and handle=?",id,role,target)==0)
            throw missing();
        scope.audit(id,p,"REVOKE_ROLE",role+"/"+target);
    }
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    @GetMapping("/{id}/audit")
    public List<Map<String,Object>> audit(@PathVariable long id,Principal p) {
        require(scope.community(id,p,false).manager());
        return db.queryForList("select id,actor,action,target,occurred_at from audit_event where community_id=? order by id desc limit 100",id);
    }
}
