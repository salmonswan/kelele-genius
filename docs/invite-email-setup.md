# Invite email: what to set up

Invites are sent by the app through Azure's email service. This is what has
been created, what you need to add at your DNS host, and what is left to do.

Nothing here touches `kelelecollective.org` itself. Every record goes on the
`genius.kelelecollective.org` subdomain, so your current mail and the
MailerLite sender line are left exactly as they are.

## Already created, in the Azure account ewutung@fikia.ug

| What | Name |
|---|---|
| Subscription | `db9ff67f-d735-4a59-803b-51516b5fb2a2` |
| Resource group | `kelele-email`, in South Africa North |
| Email service | `kelele-email`, data kept in Africa |
| Sender domain | `genius.kelelecollective.org`, waiting on DNS |

## Records to add at Hoststar

`kelelecollective.org` is registered through Name SRS AB and its DNS is
served by Hoststar, so these have to be added there. Porkbun only holds
`fikia.app`.

Full names are written out below. If the panel asks for only the part before
your domain, drop the `.kelelecollective.org` from the end.

| Type | Full name | Value |
|---|---|---|
| TXT | `genius.kelelecollective.org` | `ms-domain-verification=1e590e0e-c69b-4dbf-acd2-b51ceed222cb` |
| TXT | `genius.kelelecollective.org` | `v=spf1 include:spf.protection.outlook.com -all` |
| CNAME | `selector1-azurecomm-prod-net._domainkey.genius.kelelecollective.org` | `selector1-azurecomm-prod-net._domainkey.azurecomm.net` |
| CNAME | `selector2-azurecomm-prod-net._domainkey.genius.kelelecollective.org` | `selector2-azurecomm-prod-net._domainkey.azurecomm.net` |

Recommended as well. Without it Gmail is more likely to treat invites as
spam. It asks for reports and blocks nothing, so it cannot break anything.

| Type | Full name | Value |
|---|---|---|
| TXT | `_dmarc.genius.kelelecollective.org` | `v=DMARC1; p=none; rua=mailto:ewutung@fikia.ug` |

Two notes. The two TXT records sit on the same name, which is normal: they
are separate records. And `genius.kelelecollective.org` already has an A
record for the website. Leave it alone; these are different record types and
do not disturb it.

## Addresses

| | |
|---|---|
| Invites come from | `invites@genius.kelelecollective.org` |
| Replies go to | `genius@kelelecollective.org` |

The Azure service sends mail but runs no mailboxes, so nothing can be
received at the subdomain. That is why replies are pointed at a real
mailbox. `genius@kelelecollective.org` must exist at your mail provider, or
replies bounce. Worth sending it a test message from any account.

## Done on 2026-09-25

All four records are live and verified. The sender address exists, the
connection string is in `pass` at `kelele/azure/email-connection-string`, and
the four settings are on the staging server. One real invite was sent from
staging to a Gmail address and arrived in the inbox, not in spam. The test
invite was deleted afterwards.

The DMARC record is still not added. It is optional, and mail is being
accepted without it.

Still to do: the same four settings wherever production ends up running.
Until that happens, production cannot send an invite, which means nobody new
can apply there once the new app is live.

The app has no reply address setting yet, so replies to an invite go to
`invites@genius.kelelecollective.org`, which has no mailbox. Adding a reply
address is a small code change and is not done.

## The four settings the app reads

Named here so they can be checked on a server without hunting.

| Setting | Value |
|---|---|
| `AZURE_EMAIL_CONNECTION_STRING` | from `pass`, never in a file in this repo |
| `INVITE_SENDER_ADDRESS` | `invites@genius.kelelecollective.org` |
| `INVITE_EMAIL_ALLOWLIST` | the addresses invites may go to, while testing |
| `SITE_URL` | the site the invite link points at |

`INVITE_EMAIL_ALLOWLIST` has no default on purpose. With it unset the app
refuses to send at all and says so, so a misconfigured server can never mail
real people by accident.
