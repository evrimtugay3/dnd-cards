#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

domain=dnd-cards.evrimmutlu.io
ip=189.105.55.64
proxy=charmapp-caddy-1
caddyfile=/opt/charmapp/Caddyfile
volume=/var/lib/docker/volumes/charmapp_caddy-data/_data
site="$volume/$domain"
project=/opt/dnd-cards

die() {
    printf '%s\n' "$*" >&2
    exit 1
}

read_live() {
    docker exec "$proxy" wget -qO- http://127.0.0.1:2019/config/
}

adapt() {
    docker run --rm --entrypoint caddy \
        --mount "type=bind,src=$1,dst=/etc/caddy/Caddyfile,readonly" \
        "$image" adapt --config /etc/caddy/Caddyfile --adapter caddyfile
}

reload() {
    docker exec -i "$proxy" caddy reload --config - < "$1"
}

same_config() {
    python3 - "$1" "$2" <<'PY'
import json
import sys

with open(sys.argv[1]) as before, open(sys.argv[2]) as after:
    sys.exit(0 if json.load(before) == json.load(after) else 1)
PY
}

check_mount() {
    local destination=$1 source=$2 actual
    actual=$(docker inspect -f '{{range .Mounts}}{{println .Destination .Source}}{{end}}' "$proxy" |
        awk -v path="$destination" '$1 == path {print $2}')
    [[ "$actual" == "$source" ]] || die "Unexpected Caddy mount for $destination."
}

[[ $# == 2 && -f "$1" && "$2" =~ ^[a-f0-9]{64}$ ]] || die 'Usage: bash publish-vps.sh RELEASE.tar.gz SHA256'
archive=$(realpath -- "$1")
sha=$2
printf '%s  %s\n' "$sha" "$archive" | sha256sum --check --status || die 'Release archive checksum mismatch.'

check_mount /etc/caddy/Caddyfile "$caddyfile"
check_mount /data "$volume"
[[ -f "$caddyfile" && ! -L "$caddyfile" ]] || die 'Expected a regular Caddyfile.'
image=$(docker inspect -f '{{.Image}}' "$proxy")
mount_sha=$(docker exec "$proxy" sha256sum /etc/caddy/Caddyfile | awk '{print $1}')
host_sha=$(sha256sum "$caddyfile" | awk '{print $1}')
if [[ "$mount_sha" != "$host_sha" ]]; then
    printf '%s\n' 'Caddyfile bind differs from host file. Using the validated JSON reload workflow.'
fi

mkdir -p "$project/releases"
exec 9>"$project/.deploy.lock"
flock -n 9 || die 'A D&D Cards deploy is already running.'
backup=$(mktemp -d "$project/releases/$(date -u +%Y%m%dT%H%M%SZ).XXXXXX")
release_name=$(basename "$backup")
release_relative=".dnd-cards-releases/$release_name"
release="$volume/$release_relative"
candidate=$(mktemp /opt/charmapp/.dnd-cards-caddy.XXXXXX)
link_candidate="$volume/.dnd-cards-link-$release_name"
previous_link=
linked=0
reload_attempted=0

cleanup() {
    local status=$?
    if (( status != 0 && reload_attempted )); then
        if read_live > "$backup/live-on-error.json" &&
            same_config "$backup/candidate.json" "$backup/live-on-error.json"; then
            if reload "$backup/live-before.json"; then
                printf '%s\n' 'Previous Caddy configuration restored.' >&2
            fi
        fi
    fi
    if (( status != 0 && linked )) && [[ "$(readlink "$site")" == "$release_relative" ]]; then
        if [[ -n "$previous_link" ]]; then
            ln -s -- "$previous_link" "$link_candidate"
            mv -Tf -- "$link_candidate" "$site"
        else
            rm -f -- "$site"
        fi
    fi
    rm -f -- "$candidate" "$link_candidate"
    exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

cp -p -- "$caddyfile" "$backup/Caddyfile.before"
read_live > "$backup/live-before.json"
adapt "$backup/Caddyfile.before" > "$backup/host-before.json"
same_config "$backup/live-before.json" "$backup/host-before.json" || die 'Host Caddyfile and running configuration differ.'

cat > "$backup/site.caddy" <<'CADDY'
dnd-cards.evrimmutlu.io {
	root * /data/dnd-cards.evrimmutlu.io
	encode zstd gzip
	file_server
}
CADDY
adapt "$backup/site.caddy" > "$backup/site.json"
route_exists=$(python3 - "$backup/host-before.json" "$backup/site.json" "$domain" <<'PY'
import json
import sys

def routes(file):
    with open(file) as source:
        servers = json.load(source)["apps"]["http"]["servers"]
    return [
        route
        for server in servers.values()
        for route in server.get("routes", [])
        if any(sys.argv[3] in m.get("host", []) for m in route.get("match", []))
    ]

existing = routes(sys.argv[1])
if existing and existing != routes(sys.argv[2]):
    sys.exit(f"{sys.argv[3]} already has a different live route.")
print(int(bool(existing)))
PY
)

cp -p -- "$backup/Caddyfile.before" "$candidate"
if (( ! route_exists )); then
    printf '\n' >> "$candidate"
    cat "$backup/site.caddy" >> "$candidate"
fi
adapt "$candidate" > "$backup/candidate.json"
python3 - "$backup/host-before.json" "$backup/candidate.json" "$backup/site.json" "$domain" "$route_exists" <<'PY'
import json
import sys

before_path, after_path, route_path, domain, existed = sys.argv[1:]
with open(before_path) as source:
    before = json.load(source)
with open(after_path) as source:
    after = json.load(source)
with open(route_path) as source:
    expected = next(iter(json.load(source)["apps"]["http"]["servers"].values()))["routes"]
matches = []
for server in after["apps"]["http"]["servers"].values():
    routes = server.get("routes", [])
    for route in routes[:]:
        if any(domain in m.get("host", []) for m in route.get("match", [])):
            matches.append(route)
            if existed == "0":
                routes.remove(route)
if matches != expected or before != after:
    sys.exit("The proposed Caddyfile changes more than the expected D&D Cards route.")
PY
docker exec -i "$proxy" caddy validate --config - < "$backup/candidate.json"

if [[ -L "$site" ]]; then
    previous_link=$(readlink "$site")
    [[ "$previous_link" == .dnd-cards-releases/* && -d "$site" ]] || die 'Unexpected existing site link.'
    printf '%s\n' "$previous_link" > "$backup/previous-release"
elif [[ -e "$site" ]] || (( route_exists )); then
    die 'Existing Caddy site is not managed by this release script.'
fi

mkdir -p -- "$release"
python3 - "$archive" "$release" "$backup/manifest.sha256" <<'PY'
import hashlib
from pathlib import Path
import re
import sys
import tarfile

archive, release, manifest = map(Path, sys.argv[1:])
files = []
with tarfile.open(archive, "r:gz") as payload:
    for member in payload.getmembers():
        path = Path(member.name)
        if path.is_absolute() or ".." in path.parts or not (member.isdir() or member.isfile()):
            raise SystemExit(f"Invalid archive member {member.name!r}")
        if member.isfile():
            filename = path.as_posix()
            if not re.fullmatch(r"[a-zA-Z0-9_./-]+", filename):
                raise SystemExit(f"Unsupported public path {filename!r}")
            with payload.extractfile(member) as stream:
                files.append(f"{hashlib.file_digest(stream, 'sha256').hexdigest()}  {filename}\n")
    payload.extractall(release, filter="data")
if not (release / "index.html").is_file() or len(files) < 2:
    raise SystemExit("Release has no application entry point or accompanying files.")
manifest.write_text("".join(sorted(files)), encoding="utf-8")
PY
chmod a+rx -- "$volume/.dnd-cards-releases" "$release"
chmod -R a+rX -- "$release"
(cd "$release" && sha256sum --check --quiet "$backup/manifest.sha256")

# Keep hashed static assets reachable for tabs still running the previous release.
if [[ -n "$previous_link" && -d "$site/assets" && -d "$release/assets" ]]; then
    cp -a --update=none -- "$site/assets/." "$release/assets/"
fi

cmp -s "$caddyfile" "$backup/Caddyfile.before" || die 'The host Caddyfile changed during staging.'
read_live > "$backup/live-before-reload.json"
same_config "$backup/live-before.json" "$backup/live-before-reload.json" || die 'Caddy changed during staging.'
ln -s -- "$release_relative" "$link_candidate"
mv -Tf -- "$link_candidate" "$site"
linked=1

if (( ! route_exists )); then
    reload_attempted=1
    reload "$backup/candidate.json"
    read_live > "$backup/live-after-reload.json"
    same_config "$backup/candidate.json" "$backup/live-after-reload.json" || die 'Caddy did not load the candidate exactly.'
fi

curl_args=(--fail --silent --show-error --max-time 8 --resolve "$domain:443:$ip")
for ((attempt=1; attempt<=10; attempt++)); do
    if status=$(curl "${curl_args[@]}" --output /dev/null --write-out '%{http_code}' "https://$domain/" 2>"$backup/tls-check.log") &&
        [[ "$status" == 200 ]]; then
        break
    fi
    sleep 5
done
[[ "$status" == 200 ]] || { cat "$backup/tls-check.log" >&2; die 'HTTPS did not return 200 with a valid certificate.'; }

verified=0
while read -r expected path; do
    actual=$(curl "${curl_args[@]}" "https://$domain/$path" | sha256sum)
    [[ "${actual%% *}" == "$expected" ]] || die "HTTPS asset checksum mismatch for $path."
    ((verified+=1))
done < "$backup/manifest.sha256"
redirect=$(curl --silent --show-error --max-time 8 --output /dev/null --write-out '%{http_code} %{redirect_url}' \
    --resolve "$domain:80:$ip" "http://$domain/")
[[ "$redirect" == "308 https://$domain/" ]] || die "Unexpected HTTP redirect: $redirect."

if (( ! route_exists )); then
    cmp -s "$caddyfile" "$backup/Caddyfile.before" || die 'Host Caddyfile changed before commit.'
    read_live > "$backup/live-before-commit.json"
    same_config "$backup/candidate.json" "$backup/live-before-commit.json" || die 'Live Caddy changed before commit.'
    mv -fT -- "$candidate" "$caddyfile"
fi
reload_attempted=0
linked=0
printf 'HTTPS 200 with valid TLS and HTTP 308. Verified %s files. Release: %s\n' "$verified" "$backup"
