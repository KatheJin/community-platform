package io.github.kathejin.community.identity;

import java.security.Principal;
import java.util.Map;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@Profile("postgres")
@RestController
@RequestMapping("/api/auth")
class Accounts {
    private final JdbcTemplate db;
    private final PasswordEncoder encoder;

    private final org.springframework.core.env.Environment env;
    Accounts(JdbcTemplate db, PasswordEncoder encoder, org.springframework.core.env.Environment env) {
        this.env=env;
        this.db = db;
        this.encoder = encoder;
    }

    record Registration(@NotNull @Pattern(regexp="[a-z][a-z0-9_]{2,31}") String handle,
                        @NotNull @Size(min=12, max=128) String password, @Size(max=64) String ticket, @Size(max=200) String website) {}

    @GetMapping("/csrf")
    Map<String,String> csrf(CsrfToken token) {
        return Map.of("token", token.getToken(), "header", token.getHeaderName());
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    void register(@Valid @RequestBody Registration input,jakarta.servlet.http.HttpServletRequest request) {
        if (env.matchesProfiles("controlled") && !RegistrationTicket.consume(request.getSession(false),input.ticket(),input.website()))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"REGISTRATION_FORM_EXPIRED");
        try {
            db.update("insert into account(handle,password_hash) values (?,?)",
                    input.handle(), encoder.encode(input.password()));
        } catch (DuplicateKeyException ex) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,"HANDLE_UNAVAILABLE");
        }
    }

    record Change(@NotBlank @Size(max=128) String currentPassword,@NotNull @Size(min=12,max=128) String newPassword) {}
    @PostMapping("/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void change(@Valid @RequestBody Change input,Principal actor,jakarta.servlet.http.HttpServletRequest request) {
        String hash=db.queryForObject("select password_hash from account where handle=?",String.class,actor.getName());
        if(hash==null || !encoder.matches(input.currentPassword(),hash)) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        if(input.currentPassword().equals(input.newPassword())) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        int changed=db.update("update account set password_hash=?,credential_version=credential_version+1 where handle=? and password_hash=?",
            encoder.encode(input.newPassword()),actor.getName(),hash);
        if(changed!=1) throw new ResponseStatusException(HttpStatus.CONFLICT);
        var session=request.getSession(false);
        if(session!=null)session.invalidate();
        org.springframework.security.core.context.SecurityContextHolder.clearContext();
    }

    @GetMapping("/me")
    Map<String,String> me(Principal actor) {
        return Map.of("handle", actor.getName());
    }
}
