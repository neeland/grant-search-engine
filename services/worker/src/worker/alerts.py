"""Email digest sender for saved search alerts and approaching deadlines."""

from __future__ import annotations

import smtplib
from email.message import EmailMessage

import resend

from .config import Settings


def build_alert_digest_email(
    user_email: str,
    alert_name: str,
    matching_grants: list[dict],
    app_url: str,
) -> tuple[str, str, str]:
    subject = f"[GrantAtlas] {len(matching_grants)} match(es) for {alert_name}"
    text_lines = [f"New / matching opportunities for '{alert_name}':", ""]
    html_items = []
    for g in matching_grants:
        link = f"{app_url.rstrip('/')}/grants/{g['slug']}"
        deadline = g.get("deadline_at") or g.get("deadline_type") or "See portal"
        text_lines.append(f"- {g['title']} ({g['funder_name']}) — Deadline: {deadline}\n  {link}")
        html_items.append(
            f"<li><a href='{link}'><strong>{g['title']}</strong></a> — {g['funder_name']} "
            f"(Deadline: {deadline})</li>"
        )
    html = (
        f"<h2>{alert_name}</h2>"
        f"<p>Here are your matching research grants:</p>"
        f"<ul>{''.join(html_items)}</ul>"
        f"<p><a href='{app_url.rstrip('/')}/dashboard'>Manage your alerts</a></p>"
    )
    return subject, "\n".join(text_lines), html


def send_email(settings: Settings, to_email: str, subject: str, text_body: str, html_body: str) -> None:
    if settings.mail_provider == "resend" and settings.resend_api_key:
        resend.api_key = settings.resend_api_key
        resend.Emails.send(
            {
                "from": settings.email_from,
                "to": [to_email],
                "subject": subject,
                "text": text_body,
                "html": html_body,
            }
        )
        return

    msg = EmailMessage()
    msg["From"] = settings.email_from
    msg["To"] = to_email
    msg["Subject"] = subject
    msg.set_content(text_body)
    msg.add_alternative(html_body, subtype="html")

    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as server:
        server.send_message(msg)
