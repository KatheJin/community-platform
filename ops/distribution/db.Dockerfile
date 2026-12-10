# Same PostgreSQL major and Debian/glibc family as the previous demo.
FROM postgres:16-bookworm
RUN apt-get update \
    && DEBIAN_FRONTEND=noninteractive apt-get -y upgrade \
    && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends postgresql-16-pgvector \
    && test "$(pg_config --version | cut -d' ' -f2 | cut -d. -f1)" = 16 \
    && test -s /usr/share/postgresql/16/extension/vector.control \
    && rm -rf /var/lib/apt/lists/*
