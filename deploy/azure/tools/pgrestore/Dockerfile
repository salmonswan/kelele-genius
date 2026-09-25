# A one off image that carries a database dump into the network the database
# lives in. The database has no public address, so a restore cannot run from a
# laptop, and a shared link would mean a token that ends up in somebody's
# scrollback. The dump rides inside the image instead, and the image is deleted
# at the end of the move.
#
# The dump file is copied next to this Dockerfile just before the build and is
# never committed. `.gitignore` in this folder keeps it that way.
FROM postgres:17-alpine
COPY dump.sql /dump.sql
