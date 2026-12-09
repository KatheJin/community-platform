package io.github.kathejin.community;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:tc:postgresql:16:///foundation_test",
        "spring.datasource.driver-class-name=org.testcontainers.jdbc.ContainerDatabaseDriver",
        "spring.datasource.username=test",
        "spring.datasource.password=test"
})
@ActiveProfiles("postgres")
class MigrationIT {
    @Autowired Flyway flyway;
    @Autowired JdbcTemplate jdbc;

    @Test
    void originalFoundationRemainsAHistoryOnlyCheckpoint() {
        var v1=Flyway.configure().dataSource(flyway.getConfiguration().getDataSource())
                .schemas("foundation_checkpoint").target("1").load();
        v1.migrate();
        assertThat(jdbc.queryForObject("""
                select count(*) from foundation_checkpoint.flyway_schema_history where version='1' and success
                """,Integer.class)).isEqualTo(1);
        v1.validate();
        assertThat(v1.migrate().migrationsExecuted).isZero();
        assertThat(jdbc.queryForList("select tablename from pg_tables where schemaname='foundation_checkpoint'",
                String.class)).containsExactly("flyway_schema_history");
    }

    @Test
    void betaUpgradeBackfillsOnlySearchablePosts() {
        var source=flyway.getConfiguration().getDataSource();
        var beta=Flyway.configure().dataSource(source).schemas("beta_upgrade").target("10").load();
        beta.migrate();
        jdbc.execute("""
            do $fixture$ begin
              set local search_path=beta_upgrade,public;
              insert into account(handle,password_hash) values('historical','old');
              insert into community(name,private,owner_handle) values('Existing',false,'historical');
              insert into membership(community_id,handle,role) values(1,'historical','MEMBER');
              insert into board(community_id,name,private) values(1,'Old board',false);
              insert into post(community_id,board_id,author,title,body,hidden) values
                (1,1,'historical','Visible','Before search',false),(1,1,'historical','Hidden','Private',true);
            end $fixture$
            """);
        Flyway.configure().dataSource(source).schemas("beta_upgrade").load().migrate();
        assertThat(jdbc.queryForObject("select min(credential_version) from beta_upgrade.account",Long.class)).isEqualTo(1L);
        assertThat(jdbc.queryForObject("select sum(cardinality(tags)) from beta_upgrade.post",Long.class)).isZero();
        assertThat(jdbc.queryForList("select post_id from beta_upgrade.search_job",Long.class)).containsExactly(1L);
        assertThat(jdbc.queryForObject("select count(*) from beta_upgrade.post",Integer.class)).isEqualTo(2);
    }

    @Test
    void fullSchemaValidatesAndMigratesOnce() {
        flyway.validate();
        assertThat(flyway.migrate().migrationsExecuted).isZero();
        assertThat(jdbc.queryForList("select tablename from pg_tables where schemaname='public'",String.class))
                .contains("flyway_schema_history","account","membership","community","board","post","reply");
    }
}
