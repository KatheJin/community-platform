# Disposable VM root filesystem. measure.sh installs the VM hosts file after docker export.
FROM ubuntu:24.04
ARG DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends \
    linux-image-virtual initramfs-tools systemd-sysv udev kmod docker.io docker-compose-v2 \
    iproute2 iptables curl python3 python3-acme openssl ca-certificates && \
    printf 'virtio_pci\nvirtio_blk\next4\n' >> /etc/initramfs-tools/modules && \
    kernel=$(basename "$(ls /boot/vmlinuz-*)" | cut -d- -f2-) && \
    if test -s "/boot/initrd.img-$kernel"; then update-initramfs -u -k "$kernel"; else update-initramfs -c -k "$kernel"; fi && \
    test -s "/boot/initrd.img-$kernel" && rm -rf /var/lib/apt/lists/*
RUN systemctl enable docker && touch /opt/guest-budget-test && \
    mkdir -p /etc/systemd/system/multi-user.target.wants && \
    printf '[Unit]\nAfter=docker.service\nWants=docker.service\n[Service]\nType=oneshot\nExecStart=/bin/bash /opt/forum/ops/lowcost/ci/guest.sh\nStandardOutput=journal+console\nStandardError=journal+console\n[Install]\nWantedBy=multi-user.target\n' >/etc/systemd/system/budget.service && \
    systemctl enable budget.service
