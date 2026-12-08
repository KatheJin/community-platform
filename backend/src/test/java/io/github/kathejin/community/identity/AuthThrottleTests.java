package io.github.kathejin.community.identity;

import static org.assertj.core.api.Assertions.assertThat;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.*;
import java.time.Clock;

class AuthThrottleTests {
    @Test
    void exhaustedRegistrationBudgetCannotBeResetByForwardedHeaders() throws Exception {
        var filter = new AuthThrottle(Clock.systemUTC(),1,2);
        var request = new MockHttpServletRequest("POST","/api/auth/register");
        request.setServletPath("/api/auth/register");
        filter.doFilter(request,new MockHttpServletResponse(),new MockFilterChain());
        request.addHeader("X-Forwarded-For","192.0.2.42");
        var response = new MockHttpServletResponse();
        filter.doFilter(request,response,new MockFilterChain());
        assertThat(response.getStatus()).isEqualTo(429);
        assertThat(response.getContentAsString()).contains("AUTH_THROTTLED");
        assertThat(response.getHeader("Retry-After")).isEqualTo("60");
        assertThat(filter.allow(request.getRemoteAddr(),false)).isTrue();
        assertThat(filter.allow("192.0.2.43",true)).isTrue();
    }
    @Test
    void concurrentLoginAllowanceIsBoundedAndRefillsAtNextWindow() {
        Clock clock=org.mockito.Mockito.mock(Clock.class);
        org.mockito.Mockito.when(clock.millis()).thenReturn(60000L);
        var filter=new AuthThrottle(clock,3,2);
        long admitted=java.util.stream.IntStream.range(0,12).parallel().filter(i->filter.allow("loopback",false)).count();
        assertThat(admitted).isEqualTo(2);
        org.mockito.Mockito.when(clock.millis()).thenReturn(120000L);
        assertThat(filter.allow("loopback",false)).isTrue();
    }
}
