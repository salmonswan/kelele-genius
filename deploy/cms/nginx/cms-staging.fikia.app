# Shared-nginx vhost for the Kelele Directus admin (staging).
#
# Install to /etc/nginx/sites-available/, symlink into sites-enabled/, then
# issue a certificate for THIS NAME ONLY:
#   certbot --nginx -d cms-staging.fikia.app
# An A record for cms-staging.fikia.app must exist first: the *.fikia.app
# wildcard points elsewhere and certbot fails without it.
#
# Certbot then rewrites the installed copy: it moves the name onto a 443
# block, adds the certificate lines, and appends a second server block that
# redirects port 80 to https. This file stays as the pre-certificate version
# so it can be installed on a host that has no certificate yet, which means
# the installed copy has those extra lines and this one does not. Edit here,
# rsync, and re-run certbot rather than editing the installed copy alone.
#
# limit_req_zone is an http-level directive and is legal in this file only
# because the host includes sites-enabled at http scope. A zone name another
# project already uses fails `nginx -t`, and a failed reload takes every site
# on this host down, so the names are prefixed `kelele_`.

# Signing in. Five a minute per address, with a small burst so a person who
# mistypes twice is not locked out.
#
# Test this in both directions after installing. That it refuses abuse: post
# to /auth/login twelve times and watch for the 429. And that it does not
# refuse ordinary use: sign in through the admin in a browser and reload the
# page twice. A limit that has never been seen to refuse anything is not a
# limit, and a limit that refuses a normal sign-in is an outage.
limit_req_zone $binary_remote_addr zone=kelele_cms_staging_auth:1m rate=5r/m;

# Password reset, in its own zone rather than sharing the login one. If they
# shared, a flood of reset requests would also lock editors out of signing in,
# and a person who mistyped their password twice would then be refused the
# reset form that fixes it.
limit_req_zone $binary_remote_addr zone=kelele_cms_staging_reset:1m rate=5r/m;

server {
    server_name cms-staging.fikia.app;

    # This is an admin, not a website. It must never be indexed, and `always`
    # so the header survives an error response too.
    add_header X-Robots-Tag "noindex, nofollow" always;

    # Editors upload photographs. Directus's own limit is higher than nginx's
    # default 1m, and the failure without this is a 413 that reads like a
    # broken admin.
    client_max_body_size 32m;

    # Only the login POST is rate limited, matched exactly. An earlier version
    # limited the whole of /auth/, which also caught the /auth/?sessionOnly and
    # /auth/refresh calls the admin makes on every sign-in and every page load.
    # One sign-in costs four of them, so a sign-in plus one reload exceeded the
    # limit, and Directus renders a 429 as a full screen error whose Reload
    # Page button just repeats the failure. Everything else under /auth/ now
    # falls through to location / and is not counted.
    location = /auth/login {
        limit_req          zone=kelele_cms_staging_auth burst=3 nodelay;
        # nginx answers a refused request with 503 by default, which reads as
        # "the CMS is down" and tells a client nothing about retrying. 429 is
        # the code for this, so set it rather than take the default.
        limit_req_status   429;
        proxy_pass         http://127.0.0.1:8057;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
    }

    # /auth/password/request and /auth/password/reset, the other two ways in
    # that need no session. The request form sends mail to any address given,
    # so an unlimited one is a way to flood a mailbox, and the reset form takes
    # a token worth guessing at. The admin never calls either during ordinary
    # browsing, so nothing normal is caught here.
    location /auth/password/ {
        limit_req          zone=kelele_cms_staging_reset burst=3 nodelay;
        limit_req_status   429;
        proxy_pass         http://127.0.0.1:8057;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
    }

    location / {
        proxy_pass         http://127.0.0.1:8057;
        proxy_http_version 1.1;
        # The admin is a single-page app and uses websockets for live
        # collaboration; without these two an editor's session drops.
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        # A large photograph over a slow connection takes longer than the 60s
        # default, and the failure is a 504 mid-upload.
        proxy_read_timeout 300s;
        proxy_send_timeout 300s;
    }

    listen 80;
    listen [::]:80;
}
