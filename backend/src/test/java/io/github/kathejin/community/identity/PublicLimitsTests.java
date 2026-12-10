package io.github.kathejin.community.identity;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.assertThat;

class PublicLimitsTests {
    private final PublicLimits limits=new PublicLimits(Clock.fixed(Instant.EPOCH,ZoneOffset.UTC));
    @Test void concurrentReservationsCannotOverspendEitherBudget() {
        var global=new PublicLimits.Rule("all",30,300);
        long allowed=IntStream.range(0,500).parallel().filter(i -> limits.reserve(List.of(global,
                new PublicLimits.Rule("author/"+i%20,3,300))).retryAfter()==0).count();
        assertThat(allowed).isEqualTo(30);
        assertThat(limits.reserve(List.of(global)).retryAfter()).isEqualTo(300);
    }
    @Test void oneFailureWithFourPendingSuccessesDoesNotLockTheAccount() {
        var rule=new PublicLimits.Rule("login/person",5,300);
        var reservations=IntStream.range(0,5).mapToObj(i->limits.reserve(List.of(rule)).entry()).toList();
        limits.loginResult(rule.key(),reservations.getFirst(),false);
        for (var entry:reservations.subList(1,5)) limits.loginResult(rule.key(),entry,true);
        assertThat(limits.reserve(List.of(rule)).retryAfter()).isZero();
    }
    @Test void onlyFailedLoginsConsumeTheHandleBudget() {
        var rule=new PublicLimits.Rule("login/person",5,300);
        for(int i=0;i<7;i++) {
            var result=limits.reserve(List.of(rule));
            assertThat(result.retryAfter()).isZero();
            limits.loginResult(rule.key(),result.entry(),true);
        }
        for(int i=0;i<5;i++) limits.loginResult(rule.key(),limits.reserve(List.of(rule)).entry(),false);
        assertThat(limits.reserve(List.of(rule)).retryAfter()).isEqualTo(300);
    }
}
