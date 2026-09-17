# Shared-nginx vhost for the Kelele Directus admin (staging).
#
# Install to /etc/nginx/sites-available/, symlink into sites-enabled/, then
# issue a certificate for THIS NAME ONLY:
#   certbot --nginx -d cms-staging.fikia.app
# An A record for cms-staging.fikia.app must exist first: the *.fikia.app
# wildcard points elsewhere and certbot fails without it.
#
# limit_req_zone is an http-level directive and is legal in this file only
# because the host includes sites-enabled at http scope. A zone name another
# project already uses fails `nginx -t`, and a failed reload takes every site
# on this host down, so the name is prefixed `kelele_`.

# The admin login. Five a minute per address, with a small burst so a person
# who mistypes twice is not locked out. An auth endpoint whose rate limit has
# never been seen to refuse anything is not rate limited: after installing,
# post to /auth/login twelve times and watch for the 429.
limit_req_zone $binary_remote_addr zone=kelele_cms_staging_auth:1m rate=5r/m;

server {
    server_name cms-staging.fikia.app;

    # This is an admin, not a website. It must never be indexed, and `always`
    # so the header survives an error response too.
    add_header X-Robots-Tag "noindex, nofollow" always;

    # Editors upload photographs. Directus's own limit is higher than nginx's
    # default 1m, and the failure without this is a 413 that reads like a
    # broken admin.
    client_max_body_size 32m;

    location /auth/ {
        limit_req          zone=kelele_cms_staging_auth burst=3 nodelay;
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
