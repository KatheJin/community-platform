package io.github.kathejin.community.identity;

import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(properties={
    "spring.datasource.url=jdbc:tc:postgresql:16:///identity_test",
    "spring.datasource.driver-class-name=org.testcontainers.jdbc.ContainerDatabaseDriver",
    "spring.datasource.username=test","spring.datasource.password=test"
})
@ActiveProfiles("postgres")
class PasswordStorageIT {
    @Autowired Accounts accounts;
    @Autowired PasswordEncoder encoder;
    @Autowired JdbcTemplate db;

    @Test
    void equivalentPasswordsHaveDistinctVersionedHashesAndAuthenticate() {
        String password=UUID.randomUUID().toString();
        String suffix=UUID.randomUUID().toString().substring(0,8);
        String first=register("a"+suffix,password);
        String second=register("b"+suffix,password);
        assertThat(first).startsWith("{pbkdf2@SpringSecurity_v5_8}").doesNotContain(password).isNotEqualTo(second);
        assertThat(encoder.matches(password,first)).isTrue();
        assertThat(encoder.matches(password,second)).isTrue();
        assertThat(encoder.matches("incorrect",first)).isFalse();
    }

    private String register(String handle,String password) {
        accounts.register(new Accounts.Registration(handle,password,null,null),new org.springframework.mock.web.MockHttpServletRequest());
        return db.queryForObject("select password_hash from account where handle=?",String.class,handle);
    }
}
