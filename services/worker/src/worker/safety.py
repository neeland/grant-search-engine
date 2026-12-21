"""SSRF guards, robots.txt checking, and polite per-domain rate limiting."""

from __future__ import annotations

import ipaddress
import socket
import time
import urllib.robotparser
from urllib.parse import urlparse

BLOCKED_NETWORKS = (
    ipaddress.ip_network("0.0.0.0/8"),
    ipaddress.ip_network("10.0.0.0/8"),
    ipaddress.ip_network("100.64.0.0/10"),
    ipaddress.ip_network("127.0.0.0/8"),
    ipaddress.ip_network("169.254.0.0/16"),
    ipaddress.ip_network("172.16.0.0/12"),
    ipaddress.ip_network("192.0.0.0/24"),
    ipaddress.ip_network("192.168.0.0/16"),
    ipaddress.ip_network("::1/128"),
    ipaddress.ip_network("fc00::/7"),
    ipaddress.ip_network("fe80::/10"),
)


class UnsafeUrlError(Exception):
    """Raised when a target URL resolves to a blocked scheme or private IP."""


def is_ip_blocked(ip_str: str) -> bool:
    addr = ipaddress.ip_address(ip_str)
    if addr.is_private or addr.is_loopback or addr.is_link_local or addr.is_multicast:
        return True
    if addr.is_reserved or addr.is_unspecified:
        return True
    return any(addr in net for net in BLOCKED_NETWORKS)


def validate_public_url(url: str, *, resolve_dns: bool = True) -> None:
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https"):
        raise UnsafeUrlError(f"Disallowed URL scheme: {parsed.scheme!r}")
    host = parsed.hostname
    if not host:
        raise UnsafeUrlError("URL is missing hostname")

    # Block obvious literal local hosts immediately
    lower_host = host.lower()
    if lower_host in ("localhost", "metadata.google.internal"):
        raise UnsafeUrlError(f"Blocked host: {host}")

    # Direct IP literal check (do not catch UnsafeUrlError!)
    ip_literal: ipaddress.IPv4Address | ipaddress.IPv6Address | None = None
    try:
        ip_literal = ipaddress.ip_address(host)
    except ValueError:
        ip_literal = None

    if ip_literal is not None:
        if is_ip_blocked(str(ip_literal)):
            raise UnsafeUrlError(f"Blocked private/reserved IP: {host}")
        return

    if resolve_dns:
        try:
            infos = socket.getaddrinfo(host, parsed.port or (443 if parsed.scheme == "https" else 80))
        except socket.gaierror as exc:
            raise UnsafeUrlError(f"Could not resolve hostname {host}: {exc}") from exc
        for info in infos:
            ip_addr = info[4][0]
            if is_ip_blocked(ip_addr):
                raise UnsafeUrlError(f"Hostname {host} resolved to blocked IP {ip_addr}")


class DomainRateLimiter:
    """Enforces a minimum delay between requests to the same domain."""

    def __init__(self, min_delay_seconds: float = 1.5) -> None:
        self.min_delay = max(0.0, min_delay_seconds)
        self._last_seen: dict[str, float] = {}

    def wait(self, url: str) -> None:
        domain = (urlparse(url).hostname or "").lower()
        now = time.monotonic()
        last = self._last_seen.get(domain)
        if last is not None:
            elapsed = now - last
            if elapsed < self.min_delay:
                time.sleep(self.min_delay - elapsed)
        self._last_seen[domain] = time.monotonic()


def is_allowed_by_robots(robots_txt: str, user_agent: str, url: str) -> bool:
    rp = urllib.robotparser.RobotFileParser()
    rp.parse(robots_txt.splitlines())
    return rp.can_fetch(user_agent, url)
