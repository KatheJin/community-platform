package io.github.kathejin.community;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class BackendApplication {

    public static void main(String[] args) {
        if (args.length == 1 && args[0].equals("migrate-controlled")) {
            org.flywaydb.core.Flyway.configure()
                    .dataSource(System.getenv("SPRING_DATASOURCE_URL"), System.getenv("SPRING_DATASOURCE_USERNAME"),
                            System.getenv("COMMUNITY_DB_PASSWORD"))
                    .locations("classpath:db/migration", "classpath:db/controlled")
                    .cleanDisabled(true).load().migrate();
            return;
        }
        SpringApplication.run(BackendApplication.class, args);
    }

}
