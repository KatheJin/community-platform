package io.github.kathejin.community.identity;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import jakarta.servlet.http.HttpSession;
import org.springframework.context.annotation.Profile;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@Profile("controlled")
class RegistrationTicket {
    private record Ticket(String token,Instant issued) {}
    private static final String KEY=RegistrationTicket.class.getName();

    private final org.springframework.core.env.Environment env;
    RegistrationTicket(org.springframework.core.env.Environment env) { this.env=env; }

    @GetMapping("/api/auth/registration-ticket")
    ResponseEntity<Map<String,String>> issue(jakarta.servlet.http.HttpServletRequest request) {
        if (env.getProperty("community.demo.read-only",Boolean.class,false) || !env.getProperty("community.controlled.registration",Boolean.class,false))
            throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.FORBIDDEN);
        HttpSession session=request.getSession();
        var ticket=new Ticket(UUID.randomUUID().toString(),Instant.now());
        synchronized(session) { session.setAttribute(KEY,ticket); }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(Map.of("ticket",ticket.token()));
    }

    static boolean consume(HttpSession session,String submitted,String website) {
        if (session==null) return false;
        synchronized(session) {
            if (!(session.getAttribute(KEY) instanceof Ticket t)) return false;
            var now=Instant.now();
            if (now.isBefore(t.issued().plusSeconds(2))) return false;
            session.removeAttribute(KEY);
            return (website==null || website.isEmpty()) && t.token().equals(submitted)
                    && now.isBefore(t.issued().plusSeconds(600));
        }
    }
}
