package io.github.kathejin.community;

import org.testcontainers.utility.DockerImageName;
import org.testcontainers.utility.ImageNameSubstitutor;

public class VectorImage extends ImageNameSubstitutor {
    @Override
    public DockerImageName apply(DockerImageName original) {
        if (original.getRepository().equals("postgres") && original.getVersionPart().equals("16")) {
            return DockerImageName.parse("pgvector/pgvector:0.8.1-pg16").asCompatibleSubstituteFor("postgres");
        }
        return original;
    }
    @Override protected String getDescription() { return "PostgreSQL 16 with pgvector in forum integration tests"; }
}
