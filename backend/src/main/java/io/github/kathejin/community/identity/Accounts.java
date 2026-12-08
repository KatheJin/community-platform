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

    Accounts(JdbcTemplate db, PasswordEncoder encoder) {
        this.db = db;
        this.encoder = encoder;
    }

    record Registration(@NotNull @Pattern(regexp="[a-z][a-z0-9_]{2,31}") String handle,
                        @NotNull @Size(min=12, max=128) String password) {}

    @GetMapping("/csrf")
    Map<String,String> csrf(CsrfToken token) {
        return Map.of("token", token.getToken(), "header", token.getHeaderName());
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    void register(@Valid @RequestBody Registration input) {
        try {
            db.update("insert into account(handle,password_hash) values (?,?)",
                    input.handle(), encoder.encode(input.password()));
        } catch (DuplicateKeyException ex) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,"HANDLE_UNAVAILABLE");
        }
    }

    @GetMapping("/me")
    Map<String,String> me(Principal actor) {
        return Map.of("handle", actor.getName());
    }
}
